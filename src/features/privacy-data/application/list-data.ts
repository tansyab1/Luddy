/** What ST5 shows. No key, no voice and no text: only that they are there (FR-25). */
import {
  type ResponseData,
  type SecretId,
  type SecretInfo,
  type StoredData,
  MESSAGES,
} from "@/shared/messaging/contracts";
import { PROVIDER_TYPES, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ProviderConfig, ReadResult } from "@/shared/storage/records";

type Services = Pick<WorkerServices, "state" | "vault">;
type Options = Services & Readonly<{ settleFlag: () => Promise<void> }>;
type Provider = NonNullable<StoredData["settings"]>["providers"][number];

const SECRET_IDS: readonly SecretId[] = MESSAGES["secret.delete"].requests.app.shape.id.options;
/** The newest ones. More than the message can hold would make the whole answer unusable. */
const ROWS_MAX_COUNT = 2_000;

const valueOf = <T>(stored: ReadResult<T>): T | null =>
  stored.status === "ok" ? stored.value : null;
const isDamaged = (...stored: readonly ReadResult<unknown>[]) =>
  stored.some(({ status }) => status === "unreadable");

type Secrets = Pick<Services["vault"], "describeSecret">;
async function listSecrets(vault: Secrets): Promise<SecretInfo[]> {
  const found = await Promise.all(SECRET_IDS.map((id) => vault.describeSecret(id)));
  return found.filter((secret) => secret !== null);
}

/** What was only tried is stored as well, so it must be seen, also beside what is saved. */
async function readProviders(state: Services["state"]) {
  const listed = async (read: (type: ProviderType) => Promise<ReadResult<ProviderConfig>>) => {
    const stored = await Promise.all(PROVIDER_TYPES.map(read));
    const providers = stored.flatMap((one): Provider[] => {
      const config = valueOf(one);
      return config
        ? [{ provider: config.type, model: config.model, baseUrl: config.baseUrl }]
        : [];
    });
    return { providers, hasDamaged: isDamaged(...stored) };
  };
  const [saved, tried] = await Promise.all([listed(state.readProvider), listed(state.readTrial)]);
  return {
    providers: saved.providers,
    triedProviders: tried.providers,
    hasDamaged: saved.hasDamaged || tried.hasDamaged,
  };
}

async function listSettings(state: Services["state"]) {
  const [stored, { providers, triedProviders, hasDamaged }] = await Promise.all([
    state.readSettings(),
    readProviders(state),
  ]);
  const chosen = valueOf(stored);
  const settings: StoredData["settings"] =
    chosen || providers.length > 0 || triedProviders.length > 0
      ? {
          mode: chosen?.mode ?? null,
          activeProvider: chosen?.activeProvider ?? null,
          searchSource: chosen?.searchSource ?? "none",
          providers,
          triedProviders,
        }
      : null;
  return {
    settings,
    searchNoticeAcceptedFor: chosen?.searchNoticeAcceptedFor ?? null,
    hasDamagedSettings: hasDamaged || isDamaged(stored),
  };
}

const VOICE_STATUS = { ok: "ok", missing: "none", unreadable: "damaged" } as const;

export const createListData =
  ({ state, vault, settleFlag }: Options) =>
  async (): Promise<ResponseData<"data.list">> => {
    // The list is worth more than the flag. What is wrong with the record shows in the list.
    await settleFlag().catch(() => undefined);
    // First, because it fails if the store does not answer. The reads of `state` would say "damaged".
    const [secrets, triedSecrets] = await Promise.all([
      listSecrets(vault),
      listSecrets(vault.trial),
    ]);
    const [voice, consent, activation, usage, { hasDamagedSettings, ...settings }] =
      await Promise.all([
        vault.getVoice(),
        state.readConsent(),
        state.readActivation(),
        state.readUsage(),
        listSettings(state),
      ]);
    const flags = valueOf(activation);
    return {
      secrets,
      triedSecrets,
      ...settings,
      voice: VOICE_STATUS[voice.status],
      consent: valueOf(consent),
      installedAt: flags?.installedAt ?? null,
      activatedWithin24h: flags?.activatedWithin24h ?? "unset",
      isFlagDeleted: flags?.isFlagDeleted ?? false,
      usage: (valueOf(usage) ?? []).slice(-ROWS_MAX_COUNT),
      damaged: [
        ...(hasDamagedSettings ? (["settings"] as const) : []),
        ...(isDamaged(consent) ? (["consent"] as const) : []),
        ...(isDamaged(activation) ? (["activation"] as const) : []),
        ...(isDamaged(usage) ? (["usage"] as const) : []),
      ],
    };
  };
