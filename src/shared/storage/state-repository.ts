/**
 * Settings, providers, consent, activation and usage counts. Every call reads or writes the database:
 * nothing is kept in a variable, so no decision can rest on an old consent, mode or provider.
 *
 * Reading never throws. A database that does not answer counts as an unreadable record. Writing
 * throws `StorageError`, and then nothing has changed.
 */
import type { z } from "zod";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { USAGE_RETENTION_DAYS } from "@/shared/config/limits";
import type { ProviderType } from "@/shared/messaging/errors";
import { allOfKind, inStore, recordKey, type Store, StorageError, trialChanged } from "./database";
import {
  type Activation,
  activationRecord,
  type Consent,
  consentRecord,
  parseRecord,
  type ProviderConfig,
  providerRecord,
  type ReadResult,
  type Settings,
  settingsRecord,
  toRecord,
  type UsageRecord,
  usageRecord,
} from "./records";

const DAY_MS = 86_400_000;

const NOTHING_CHOSEN: Settings = {
  mode: null,
  activeProvider: null,
  searchSource: "none",
  searchNoticeAcceptedFor: null,
};
const NOTHING_RECORDED: Activation = {
  installedAt: null,
  activatedWithin24h: "unset",
  isFlagDeleted: false,
};

const SETTINGS = recordKey("settings");
const CONSENT = recordKey("consent");
const ACTIVATION = recordKey("activation");
const usageKey = ({ date, event, providerType, outcome }: Omit<UsageRecord, "count">) =>
  recordKey("usage", date, event, providerType ?? "none", outcome);

type Options = Readonly<{
  /** Runs after every write, when the new data can be read. It sends `state.changed`. */
  onWrite: () => Promise<void>;
  /**
   * The same for counts and the flag, which are written after every request. No job and no page of
   * LinkedIn depends on them, so they need not hear of it. Without it, `onWrite` runs.
   */
  onCount?: () => Promise<void>;
}>;

const unreadable = { status: "unreadable" } as const;

const orUnreadable = <T>(reading: Promise<ReadResult<T>>): Promise<ReadResult<T>> =>
  reading.catch((error: unknown) => {
    if (error instanceof StorageError) return unreadable;
    throw error;
  });

const read = <Schema extends z.ZodType>(key: string, schema: Schema) =>
  orUnreadable(
    inStore("state", "readonly", async (store) => parseRecord(schema, await store.get(key))),
  );

/** The stored value, or `fallback` if there is none. A damaged record stops the change. */
async function current<Schema extends z.ZodType>(
  store: Store,
  key: string,
  schema: Schema,
  fallback: z.infer<Schema>,
): Promise<z.infer<Schema>> {
  const stored = parseRecord(schema, await store.get(key));
  if (stored.status === "unreadable") throw new StorageError("UnreadableRecord");
  return stored.status === "ok" ? stored.value : fallback;
}

/** ISO dates sort by time, so everything before the first day to keep is one range of keys. */
function expiredUsage(today: string): IDBKeyRange {
  const firstDay = new Date(Date.parse(today) - USAGE_RETENTION_DAYS * DAY_MS);
  const until = recordKey("usage", firstDay.toISOString().slice(0, "2026-01-01".length));
  return IDBKeyRange.bound(recordKey("usage", ""), until, false, true);
}

async function readUsage(): Promise<ReadResult<UsageRecord[]>> {
  const stored = await inStore("state", "readonly", (store) => store.getAll(allOfKind("usage")));
  const counts = stored.map((one) => parseRecord(usageRecord, one));
  const readable = counts.flatMap((one) => (one.status === "ok" ? [one.value] : []));
  return readable.length === counts.length ? { status: "ok", value: readable } : unreadable;
}

type Write = (work: (store: Store) => Promise<void>) => Promise<void>;
/** For work that may find nothing to do: false means that it has written nothing. */
type WriteIf = (work: (store: Store) => Promise<boolean>) => Promise<void>;

const statusOf = (consent: ReadResult<Consent>) => {
  if (consent.status !== "ok") return "missing";
  return consent.value.version === DISCLOSURE_VERSION ? "given" : "outdated";
};

/** In the same transaction as the write, so nothing is kept after consent was taken back. */
const hasAgreed = async (store: Store) =>
  statusOf(parseRecord(consentRecord, await store.get(CONSENT))) === "given";

type SettingsChange = (now: Settings) => Settings;

const settingsChange = (change: SettingsChange) => async (store: Store) => {
  const settings = await current(store, SETTINGS, settingsRecord, NOTHING_CHOSEN);
  await store.put(toRecord(settingsRecord, change(settings)), SETTINGS);
};

const settingsPart = (write: Write) => ({
  readSettings: () => read(SETTINGS, settingsRecord),
  updateSettings: (change: Partial<Settings>) =>
    write(settingsChange((now) => ({ ...now, ...change }))),
  /** For a change that depends on what is stored. If `change` throws, nothing changes. */
  changeSettings: (change: SettingsChange) => write(settingsChange(change)),
  /** The same for `keepTrial` of the vault, which changes a key in the same transaction. */
  settingsChange,
  /** Also removes the configuration of every provider (architecture §6, "View and delete"). */
  deleteSettings: () =>
    write(async (store) => {
      await store.delete(SETTINGS);
      await store.delete(allOfKind("provider"));
      await store.delete(allOfKind("provider-trial"));
    }),
});

const providerPart = (write: Write) => ({
  readProvider: (type: ProviderType) => read(recordKey("provider", type), providerRecord),
  saveProvider: (config: ProviderConfig) =>
    write((store) =>
      store.put(toRecord(providerRecord, config), recordKey("provider", config.type)),
    ),
  /** Also what is tried of it. If it is the active one, none is active afterwards. */
  deleteProvider: (type: ProviderType) =>
    write(async (store) => {
      const settings = parseRecord(settingsRecord, await store.get(SETTINGS));
      if (settings.status === "ok" && settings.value.activeProvider === type) {
        const rest = { ...settings.value, activeProvider: null };
        await store.put(toRecord(settingsRecord, rest), SETTINGS);
      }
      await store.delete(recordKey("provider", type));
      await store.delete(recordKey("provider-trial", type));
    }),
  deleteTrial: (type: ProviderType) =>
    write((store) => store.delete(recordKey("provider-trial", type))),
  /**
   * For `keepTrial` of the vault, which changes the key in the same transaction. `config` was tested:
   * if another model or address is tried by now, nothing changes.
   */
  replaceProvider:
    (config: ProviderConfig) =>
    async (store: Store): Promise<void> => {
      const tried = await store.get(recordKey("provider-trial", config.type));
      const latest = tried ?? (await store.get(recordKey("provider", config.type)));
      const now = parseRecord(providerRecord, latest);
      const isTested =
        now.status === "ok" &&
        now.value.model === config.model &&
        now.value.baseUrl === config.baseUrl;
      if (!isTested) throw trialChanged();
      await store.put(toRecord(providerRecord, config), recordKey("provider", config.type));
      await store.delete(recordKey("provider-trial", config.type));
    },
  /** What a connection test tries. No draft is ever made with it. */
  readTrial: (type: ProviderType) => read(recordKey("provider-trial", type), providerRecord),
  saveTrial: (config: ProviderConfig) =>
    write((store) =>
      store.put(toRecord(providerRecord, config), recordKey("provider-trial", config.type)),
    ),
});

const consentPart = (write: Write) => ({
  readConsent: () => read(CONSENT, consentRecord),
  /** What the gate asks. A damaged record, or none, means that the user has not agreed. */
  consentStatus: async (): Promise<"given" | "missing" | "outdated"> =>
    statusOf(await read(CONSENT, consentRecord)),
  saveConsent: (consent: Consent) =>
    write((store) => store.put(toRecord(consentRecord, consent), CONSENT)),
  /** Also the accepted search notice, so the next search explains itself again (architecture §6). */
  deleteConsent: () =>
    write(async (store) => {
      const settings = parseRecord(settingsRecord, await store.get(SETTINGS));
      if (settings.status === "ok" && settings.value.searchNoticeAcceptedFor !== null) {
        const rest = { ...settings.value, searchNoticeAcceptedFor: null };
        await store.put(toRecord(settingsRecord, rest), SETTINGS);
      }
      await store.delete(CONSENT);
    }),
});

const activationChange = (change: Partial<Activation>) => async (store: Store) => {
  const activation = await current(store, ACTIVATION, activationRecord, NOTHING_RECORDED);
  await store.put(toRecord(activationRecord, { ...activation, ...change }), ACTIVATION);
};

/** Whoever deletes a part of a damaged record gets rid of all of it: nothing else can be done with it. */
const activationDeletion = (change: Partial<Activation>) => async (store: Store) => {
  const stored = parseRecord(activationRecord, await store.get(ACTIVATION));
  const rest = stored.status === "ok" ? stored.value : { ...NOTHING_RECORDED, isFlagDeleted: true };
  await store.put(toRecord(activationRecord, { ...rest, ...change }), ACTIVATION);
};

const activationPart = (write: Write, countIf: WriteIf) => ({
  readActivation: () => read(ACTIVATION, activationRecord),
  /** Does nothing if there is a record, so a deleted install time is not written again. */
  recordInstall: (at: string): Promise<void> =>
    countIf(async (store) => {
      if ((await store.get(ACTIVATION)) !== undefined) return false;
      const activation = { ...NOTHING_RECORDED, installedAt: at };
      await store.put(toRecord(activationRecord, activation), ACTIVATION);
      return true;
    }),
  /** `decide` says what the flag becomes, or null to leave it. Without a record nothing is written. */
  settleActivation: (decide: (now: Activation) => "yes" | "no" | null): Promise<void> =>
    countIf(async (store) => {
      const isPossible = (await hasAgreed(store)) && (await store.get(ACTIVATION)) !== undefined;
      if (!isPossible) return false;
      const now = await current(store, ACTIVATION, activationRecord, NOTHING_RECORDED);
      const activatedWithin24h = decide(now);
      if (activatedWithin24h === null) return false;
      await store.put(toRecord(activationRecord, { ...now, activatedWithin24h }), ACTIVATION);
      return true;
    }),
  updateActivation: (change: Partial<Activation>) => write(activationChange(change)),
  deleteInstallTime: () => write(activationDeletion({ installedAt: null })),
  /** It is never worked out again (architecture §6). */
  deleteActivationFlag: () =>
    write(activationDeletion({ activatedWithin24h: "unset", isFlagDeleted: true })),
});

type NewUsage = Omit<UsageRecord, "count">;

const addOne = async (store: Store, event: NewUsage) => {
  const key = usageKey(event);
  const stored = await current(store, key, usageRecord, { ...event, count: 0 });
  await store.delete(expiredUsage(event.date));
  await store.put(toRecord(usageRecord, { ...stored, count: stored.count + 1 }), key);
};

const usagePart = (write: Write, countIf: WriteIf) => ({
  readUsage: () => orUnreadable(readUsage()),
  /** Adds one to the count of this day, event, provider and outcome. */
  addUsage: (event: NewUsage) =>
    countIf(async (store) => {
      await addOne(store, event);
      return true;
    }),
  addUsageIfAgreed: (event: NewUsage) =>
    countIf(async (store) => {
      if (!(await hasAgreed(store))) return false;
      await addOne(store, event);
      return true;
    }),
  deleteUsage: () => write((store) => store.delete(allOfKind("usage"))),
});

export function createStateRepository({ onWrite, onCount = onWrite }: Options) {
  const write: Write = async (work) => {
    await inStore("state", "readwrite", work);
    await onWrite();
  };
  const countIf: WriteIf = async (work) => {
    // Counts are written at the end of a request, and the next one must not wait for the disk.
    if (await inStore("state", "readwrite", work, "relaxed")) await onCount();
  };
  return {
    ...settingsPart(write),
    ...providerPart(write),
    ...consentPart(write),
    ...activationPart(write, countIf),
    ...usagePart(write, countIf),
  };
}

export type StateRepository = ReturnType<typeof createStateRepository>;
