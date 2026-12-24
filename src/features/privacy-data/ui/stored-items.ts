/** The rows of ST5 as data: what is stored, why, and what deletes it. */
import type { ServiceDescription } from "@/features/research/domain/search-service";
import { data as text } from "@/shared/i18n/en/data";
import { providerSettings } from "@/shared/i18n/en/provider-settings";
import { providers as providerTexts } from "@/shared/i18n/en/providers";
import { formatDateTime, formatFullDate } from "@/shared/i18n/format";
import { ask } from "@/shared/messaging/client";
import type { SecretInfo, StoredData } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";

type Remove = () => Promise<Readonly<{ ok: boolean }>>;
type DataItem = "settings" | "consent" | "usage" | "activation" | "install-time";

export type StoredItem = Readonly<{
  id: string;
  name: string;
  /** Inside a sentence: "voice profile". */
  item: string;
  /** What the row says. Settings and counts are shown as lists of their own. */
  lines: readonly string[];
  isStored: boolean;
  isDamaged: boolean;
  reason: string;
  remove: Remove;
}>;

const removeItem =
  (item: DataItem): Remove =>
  () =>
    ask("data.delete", { item });

type Fields = Pick<StoredItem, "id" | "name" | "item" | "reason" | "remove">;
type Value = Readonly<{ lines: readonly string[]; isDamaged?: boolean; damaged?: string }>;

/** Nothing to show means that nothing is stored, unless it is damaged. */
function itemOf(fields: Fields, { lines, isDamaged = false, damaged }: Value): StoredItem {
  const shown = isDamaged ? [damaged ?? text.damaged] : lines;
  const isStored = shown.length > 0;
  return { ...fields, isDamaged, isStored, lines: isStored ? shown : [text.nothing] };
}

const { keys } = providerSettings;
const TYPES = Object.keys(providerTexts.names) as ProviderType[];

function keyWords({ status, keyMode, last4 }: SecretInfo): string {
  if (status === "gone") return keys.gone;
  return keyMode === "session" ? keys.session : keys.stored({ last4 });
}

const isDamagedKey = (secret: SecretInfo | undefined) => secret?.status === "damaged";
function triedWords({ status, last4 }: SecretInfo): string {
  if (status === "damaged") return text.values.triedDamagedKey;
  return text.values.triedKey({ last4 });
}

/** `known`: what is lost with the key that Luddy uses. */
const reasonFor = ({ secrets, triedSecrets }: StoredData, id: SecretInfo["id"], known: string) => {
  const has = (all: readonly SecretInfo[]) => all.some((one) => one.id === id);
  return has(triedSecrets) && !has(secrets) ? text.reasons.triedKey : known;
};

/** The key that Luddy uses, and one that was only tried. Deleting the row deletes both. */
function secretValue(
  { secrets, triedSecrets }: StoredData,
  id: SecretInfo["id"],
  wordsOf = (words: string) => words,
): Value {
  const [saved, tried] = [secrets, triedSecrets].map((all) => all.find((one) => one.id === id));
  const savedWords = saved && (isDamagedKey(saved) ? keys.damaged : keyWords(saved));
  return {
    lines: [savedWords, tried && triedWords(tried)]
      .filter((words) => words !== undefined)
      .map(wordsOf),
    // With a second line that can be read, the row says both.
    isDamaged: isDamagedKey(saved) && !tried,
    damaged: keys.damaged,
  };
}

function keyItems(data: StoredData): StoredItem[] {
  const found = TYPES.flatMap((type) => {
    const id = `provider:${type}` as const;
    const value = secretValue(data, id);
    if (value.lines.length === 0) return [];
    const provider = { provider: providerTexts.names[type] };
    const fields = {
      ...{ id, name: text.names.key(provider), item: text.items.key(provider) },
      ...{
        reason: reasonFor(data, id, text.reasons.key),
        remove: () => ask("secret.delete", { id }),
      },
    };
    return [itemOf(fields, value)];
  });
  if (found.length > 0) return found;
  const nothing = {
    ...{ id: "keys", name: text.names.keys, item: text.names.keys, reason: "" },
    remove: () => Promise.resolve({ ok: true }),
  };
  return [itemOf(nothing, { lines: [] })];
}

/** No service in this build: no row (R-030). */
const searchKeyItems = (data: StoredData, services: readonly ServiceDescription[]): StoredItem[] =>
  services.map(({ id: service, label }) => {
    const id = `search:${service}` as const;
    const fields = {
      ...{ id, name: text.names.searchKey, item: text.items.searchKey },
      ...{
        reason: reasonFor(data, id, text.reasons.searchKey),
        remove: () => ask("secret.delete", { id }),
      },
    };
    const ofService = (words: string) => text.values.ofService({ service: label, words });
    return itemOf(fields, secretValue(data, id, ofService));
  });

function consentItem({ consent, searchNoticeAcceptedFor, damaged }: StoredData): StoredItem {
  const { values } = text;
  const notice = searchNoticeAcceptedFor ? values.noticeAccepted : values.noticeOpen;
  const lines = consent ? [values.consent({ date: formatFullDate(consent.agreedAt) }), notice] : [];
  const { names, items, reasons } = text;
  return itemOf(
    {
      ...{ id: "consent", name: names.consent, item: items.consent, reason: reasons.consent },
      remove: removeItem("consent"),
    },
    { lines, isDamaged: damaged.includes("consent") },
  );
}

/** The flag always says something, but there is only something to delete once it is recorded. */
function flagItem(data: StoredData): StoredItem {
  const { installedAt, activatedWithin24h: flag, isFlagDeleted, damaged } = data;
  const { activation } = text.values;
  const isClosed = flag === "unset" && (isFlagDeleted || installedAt === null);
  const fields = {
    ...{ id: "activation", name: text.names.activation, item: text.items.activation },
    ...{ reason: text.reasons.activation, remove: removeItem("activation") },
  };
  const line = isClosed && isFlagDeleted ? activation.deleted : activation[flag];
  const item = itemOf(fields, { lines: [line], isDamaged: damaged.includes("activation") });
  return { ...item, isStored: item.isDamaged || flag !== "unset" };
}

function installItem({ installedAt, activatedWithin24h, isFlagDeleted }: StoredData): StoredItem {
  const isOpen = activatedWithin24h === "unset" && !isFlagDeleted;
  const { installTime, installTimeOpen } = text.reasons;
  return itemOf(
    {
      ...{ id: "install-time", name: text.names.installTime, item: text.items.installTime },
      ...{ reason: isOpen ? installTimeOpen : installTime, remove: removeItem("install-time") },
    },
    { lines: installedAt ? [formatDateTime(installedAt)] : [] },
  );
}

/** `voice`: what the profile holds, if that may be read. */
export function itemsOf(
  data: StoredData,
  services: readonly ServiceDescription[],
  voice: string | null,
): readonly StoredItem[] {
  const { names, items, reasons, values } = text;
  const has = (item: StoredData["damaged"][number]) => data.damaged.includes(item);
  return [
    ...keyItems(data),
    ...searchKeyItems(data, services),
    itemOf(
      {
        ...{ id: "settings", name: names.settings, item: items.settings },
        ...{ reason: reasons.settings, remove: removeItem("settings") },
      },
      { lines: data.settings ? [names.settings] : [], isDamaged: has("settings") },
    ),
    itemOf(
      {
        ...{ id: "voice", name: names.voice, item: items.voice, reason: reasons.voice },
        remove: () => ask("voice.delete", {}),
      },
      {
        lines: data.voice === "none" ? [] : [voice ?? values.voice],
        isDamaged: data.voice === "damaged",
      },
    ),
    consentItem(data),
    itemOf(
      {
        ...{ id: "usage", name: names.usage, item: items.usage, reason: reasons.usage },
        remove: removeItem("usage"),
      },
      { lines: data.usage.length > 0 ? [names.usage] : [], isDamaged: has("usage") },
    ),
    flagItem(data),
    installItem(data),
  ];
}
