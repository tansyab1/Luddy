/**
 * Keys and the voice profile, encrypted with AES-GCM 256 (ADR-0003). `withSecret` is the only way to
 * a decrypted key, and only for the destination that the key was saved for. No error holds a key or
 * an address.
 *
 * What it does not protect against: malware, an unlocked Chrome profile, or a copy of the whole
 * profile, because the vault's own key lies in the same profile.
 */
import { z } from "zod";
import {
  MESSAGES,
  type SecretId,
  type SecretInfo,
  type VoiceProfile,
  voiceProfile,
} from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import { NetworkFailure } from "@/shared/net/network-failure";
import { parseAddress } from "@/shared/lib/address";
import {
  inStore,
  inStores,
  recordKey,
  StorageError,
  type Store,
  TRIAL_CHANGED,
  trialChanged,
} from "./database";
import { parseRecord, type ReadResult, SCHEMA_VERSION } from "./records";
import { inSession, type SessionArea } from "./session-area";

const ALGORITHM = { name: "AES-GCM", length: 256 };
const IV_BYTES = 12;
const LAST_CHARS_SHOWN = 4;
/** Of a shorter key, four characters would be too large a part. */
const SHORTEST_KEY_TO_SHOW = 2 * LAST_CHARS_SHOWN;

const VAULT_KEY = recordKey("vault-key");
const VOICE = recordKey("voice");

type Bytes = Uint8Array<ArrayBuffer>;
type KeyMode = SecretInfo["keyMode"];
/** A key that a connection test tries is kept apart from the saved one until it has worked. */
type Slot = "secret" | "secret-trial";
type Secret = Readonly<{ value: string; origin: string; keyMode: KeyMode }>;

export type VaultFailure = "missing" | "gone" | "damaged" | "wrong_origin" | "work_failed";

export class VaultError extends Error {
  override readonly name = "VaultError";

  constructor(readonly reason: VaultFailure) {
    super(`The vault refused: ${reason}`);
  }
}

// Records
const bytes = z.custom<Bytes>((value) => value instanceof Uint8Array);
const sealed = z.object({ iv: bytes, ciphertext: bytes });
const { id: secretId } = MESSAGES["secret.set"].requests.app.shape;
const { last4 } = MESSAGES["secret.set"].response.shape;

/** New with every write, so that a test can keep exactly the key that it was made with. */
const revision = z.string().default("");
const secretRecord = z.discriminatedUnion("keyMode", [
  sealed.extend({
    keyMode: z.literal("stored"),
    id: secretId,
    origin: z.string(),
    last4,
    revision,
  }),
  /** Only a note that there was a key. The key and its last characters are never on disk. */
  z.object({ keyMode: z.literal("session"), id: secretId, origin: z.string(), revision }),
]);
/**
 * By revision: the note on disk names the one that counts. A new key is written beside the old one, and
 * the change of the note is the moment when it replaces it. So a failure at any step leaves one whole.
 */
const sessionSecrets = z.record(
  z.string(),
  z.object({ origin: z.string(), value: z.string().min(1) }),
);
type SessionSecrets = z.infer<typeof sessionSecrets>;

/** Not strict: after a rollback, a field of the newer release is ignored. */
const voiceRecord = z.object(voiceProfile.shape);

/** An exportable or weaker key was not made here. */
const vaultKeyRecord = z.object({
  key: z.custom<CryptoKey>(
    (key) =>
      key instanceof CryptoKey &&
      !key.extractable &&
      key.algorithm.name === ALGORITHM.name &&
      (key.algorithm as AesKeyAlgorithm).length === ALGORITHM.length,
  ),
});

// Encryption
type Sealed = z.infer<typeof sealed>;

/** The names of what is encrypted, authenticated with it. As JSON, so that parts cannot run together. */
const context = (...parts: readonly string[]) =>
  new TextEncoder().encode(JSON.stringify(["luddy", ...parts]));
const secretContext = (id: SecretId, origin: string, keyMode: KeyMode, lastChars: string) =>
  context("secret", id, origin, keyMode, lastChars);
const VOICE_CONTEXT = context("voice");

async function seal(key: CryptoKey, text: string, additionalData: Bytes): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = new TextEncoder().encode(text);
  const ciphertext = await crypto.subtle.encrypt(
    { name: ALGORITHM.name, iv, additionalData },
    key,
    data,
  );
  return { iv, ciphertext: new Uint8Array(ciphertext) };
}

/** Null if the key is missing, or if anything was changed since `seal`. */
async function unseal(
  key: CryptoKey | null,
  { iv, ciphertext }: Sealed,
  additionalData: Bytes,
): Promise<string | null> {
  if (!key) return null;
  try {
    const algorithm = { name: ALGORITHM.name, iv, additionalData };
    return new TextDecoder().decode(await crypto.subtle.decrypt(algorithm, key, ciphertext));
  } catch {
    // Web Crypto gives no reason, on purpose: the caller reports the record as damaged.
    return null;
  }
}

const readRaw = (key: string) => inStore("vault", "readonly", (store) => store.get(key));
const write = (key: string, record: object) =>
  inStore("vault", "readwrite", (store) =>
    store.put({ schemaVersion: SCHEMA_VERSION, ...record }, key),
  );
const erase = (key: string) => inStore("vault", "readwrite", (store) => store.delete(key));

const usableKey = (stored: unknown): CryptoKey | null => {
  const record = parseRecord(vaultKeyRecord, stored);
  return record.status === "ok" ? record.value.key : null;
};
const readVaultKey = async () => usableKey(await readRaw(VAULT_KEY));

/**
 * The vault's key, made at the first write. A key that is lost or unusable is replaced: what it had
 * encrypted cannot be read any more in either case, and the user must be able to add a key again.
 */
async function vaultKeyForWriting(): Promise<CryptoKey> {
  const existing = await readVaultKey();
  if (existing) return existing;
  const made = await crypto.subtle.generateKey(ALGORITHM, false, ["encrypt", "decrypt"]);
  return inStore("vault", "readwrite", async (store) => {
    // Another write may have made one in the meantime.
    const winner = usableKey(await store.get(VAULT_KEY));
    if (winner) return winner;
    await store.put({ schemaVersion: SCHEMA_VERSION, key: made }, VAULT_KEY);
    return made;
  });
}

// Secrets
const lastCharsOf = (value: string) =>
  value.length < SHORTEST_KEY_TO_SHOW ? "" : value.slice(-LAST_CHARS_SHOWN);

const isOrigin = (value: string) => parseAddress(value)?.origin === value;

/** What is known about a key, with its value only if it can be used. */
type Opened = Readonly<{
  info: SecretInfo;
  origin: string | null;
  value: string | null;
  revision: string;
}>;

const isDamaged = (id: SecretId, keyMode: KeyMode, lastChars = ""): SecretInfo => ({
  id,
  status: "damaged",
  keyMode,
  last4: lastChars,
});

async function openStored(
  id: SecretId,
  record: Extract<z.infer<typeof secretRecord>, { keyMode: "stored" }>,
): Promise<Opened> {
  const { origin, keyMode, last4: lastChars } = record;
  const additionalData = secretContext(id, origin, keyMode, lastChars);
  const value = await unseal(await readVaultKey(), record, additionalData);
  const info: SecretInfo =
    value === null
      ? isDamaged(id, keyMode, lastChars)
      : { id, status: "ok", keyMode, last4: lastChars };
  return { info, origin, value, revision: record.revision };
}

/** Something else than Luddy's own entries counts as none. */
const readSessionSecrets = (stored: unknown): ReadonlyMap<string, SessionSecrets[string]> =>
  new Map(Object.entries(sessionSecrets.safeParse(stored).data ?? {}));

async function openFromSession(
  slot: Slot,
  record: Extract<z.infer<typeof secretRecord>, { keyMode: "session" }>,
  session: SessionArea,
): Promise<Opened> {
  const { id, origin, revision: current } = record;
  const found = { origin, value: null, revision: current };
  const keyMode = "session";
  const key = recordKey(slot, id);
  const { [key]: stored } = await inSession(session.get(key));
  if (stored === undefined) {
    return { ...found, info: { id, status: "gone", keyMode, last4: "" } };
  }
  const data = readSessionSecrets(stored).get(current);
  if (data?.origin !== origin) return { ...found, info: isDamaged(id, keyMode) };
  const info: SecretInfo = { id, status: "ok", keyMode, last4: lastCharsOf(data.value) };
  return { ...found, info, value: data.value };
}

async function open(slot: Slot, id: SecretId, session: SessionArea): Promise<Opened | null> {
  const record = parseRecord(secretRecord, await readRaw(recordKey(slot, id)));
  if (record.status === "missing") return null;
  if (record.status === "unreadable") {
    return { info: isDamaged(id, "stored"), origin: null, value: null, revision: "" };
  }
  return record.value.keyMode === "stored"
    ? openStored(id, record.value)
    : openFromSession(slot, { ...record.value, id }, session);
}

/** Luddy's own errors. They hold code words only, unless somebody adds something to one. */
const SAFE_ERRORS = [VaultError, NetworkFailure, AppFailure, StorageError];

const isPlain = (value: object) =>
  value instanceof Error ||
  Array.isArray(value) ||
  Object.getPrototypeOf(value) === Object.prototype;

/** True if a log could show the secret. An object that does not show what it holds counts as one. */
function mayShow(value: unknown, secret: string, seen = new Set<unknown>()): boolean {
  if (typeof value !== "object" || value === null) return String(value).includes(secret);
  if (seen.has(value)) return false;
  if (!isPlain(value)) return true;
  seen.add(value);
  return Reflect.ownKeys(value).some(
    (key) => String(key).includes(secret) || mayShow(Reflect.get(value, key), secret, seen),
  );
}

const isSafe = (error: unknown, secret: string) =>
  SAFE_ERRORS.some((kind) => error instanceof kind) && !mayShow(error, secret);

type Queue = <T>(write: () => Promise<T>) => Promise<T>;

/**
 * Runs one write after the other, in the order of the calls. Without it a deletion could end before
 * a save that began earlier, and leave a key that nothing points to.
 */
function createQueue(): Queue {
  let last: Promise<unknown> = Promise.resolve();
  return (write) => {
    const result = last.then(write);
    // The caller gets the failure. The next write must run all the same.
    last = result.catch(() => undefined);
    return result;
  };
}

type Options = Readonly<{
  session: SessionArea;
  /**
   * Runs after every write. It sends `state.changed`, because screens show the state of keys. It is
   * not part of the queue, so it may start a write itself.
   */
  onWrite: () => Promise<void>;
}>;
type Parts = Options & Readonly<{ queue: Queue }>;

/** Puts a key beside the ones that are there. It counts from the moment when the note names it. */
async function addToSession(
  key: string,
  revision: string,
  secret: SessionSecrets[string],
  session: SessionArea,
): Promise<void> {
  const { [key]: stored } = await inSession(session.get(key));
  const earlier = Object.fromEntries(readSessionSecrets(stored));
  await inSession(session.set({ [key]: { ...earlier, [revision]: secret } }));
}

async function save(
  key: string,
  id: SecretId,
  { value, origin, keyMode }: Secret,
  session: SessionArea,
): Promise<void> {
  const newRevision = crypto.randomUUID();
  if (keyMode === "session") {
    const secret = { origin, value };
    await addToSession(key, newRevision, secret, session);
    // The note also removes a stored key from disk.
    await write(key, { id, origin, keyMode, revision: newRevision });
    return inSession(session.set({ [key]: { [newRevision]: secret } }));
  }
  const lastChars = lastCharsOf(value);
  const additionalData = secretContext(id, origin, keyMode, lastChars);
  const encrypted = await seal(await vaultKeyForWriting(), value, additionalData);
  await write(key, {
    id,
    origin,
    keyMode,
    last4: lastChars,
    revision: newRevision,
    ...encrypted,
  });
  return inSession(session.remove(key));
}

const slotPart = ({ session, onWrite, queue }: Parts, slot: Slot) => ({
  /** Replaces the key of this provider or service. `origin` is the only place it may ever go to. */
  putSecret: async (id: SecretId, secret: Secret): Promise<void> => {
    if (!isOrigin(secret.origin)) throw new VaultError("wrong_origin");
    await queue(() => save(recordKey(slot, id), id, secret, session));
    await onWrite();
  },

  /**
   * Gives the decrypted key to `work` for the length of one call. `origin` is where `work` will send
   * it; any other than the saved one is refused. `work` must not return or keep the key. An error of
   * `work` that is none of Luddy's own is replaced, whatever it holds. `revision` names this key.
   */
  withSecret: async <T>(
    id: SecretId,
    origin: string,
    work: (secret: string, revision: string) => Promise<T>,
  ): Promise<T> => {
    const opened = await open(slot, id, session);
    if (!opened) throw new VaultError("missing");
    if (opened.origin !== null && opened.origin !== origin) throw new VaultError("wrong_origin");
    const { info, value } = opened;
    if (value === null) throw new VaultError(info.status === "gone" ? "gone" : "damaged");
    try {
      return await work(value, opened.revision);
    } catch (error) {
      throw isSafe(error, value) ? error : new VaultError("work_failed");
    }
  },

  /** What a screen may show. Null: there is no key. It decrypts, so a damaged key is found here. */
  describeSecret: async (id: SecretId): Promise<SecretInfo | null> =>
    (await open(slot, id, session))?.info ?? null,
});

/** What a record says about its key. A damaged one belongs to no origin. */
const noteOnDisk = (
  stored: unknown,
): Readonly<{ origin: string | null; revision: string | null }> => {
  const record = parseRecord(secretRecord, stored);
  return record.status === "ok" ? record.value : { origin: null, revision: null };
};

const trialPart = (parts: Parts) => ({
  ...slotPart(parts, "secret-trial"),

  /** Only the tried key. The saved one stays. */
  deleteSecret: async (id: SecretId): Promise<void> => {
    const key = recordKey("secret-trial", id);
    await parts.queue(async () => {
      await inSession(parts.session.remove(key));
      await erase(key);
    });
    await parts.onWrite();
  },

  /** Forgets a tried key that belongs to another origin than the one that is tried now. */
  keepOnlyFor: async (id: SecretId, origin: string): Promise<void> => {
    const { session, queue, onWrite } = parts;
    const key = recordKey("secret-trial", id);
    const isDeleted = await queue(async () => {
      const stored = await readRaw(key);
      if (stored === undefined || noteOnDisk(stored).origin === origin) return false;
      await inSession(session.remove(key));
      await erase(key);
      return true;
    });
    if (isDeleted) await onWrite();
  },
});

/** What a test was made with. `revision` null: without a tried key. */
type TestedKey = Readonly<{ origin: string; revision: string | null }>;

/** The change of both records of a key, in the transaction that also changes the provider. */
async function moveTrial(store: Store, id: SecretId, tested: TestedKey) {
  const [saved, tried] = [recordKey("secret", id), recordKey("secret-trial", id)];
  const record = await store.get(tried);
  // Another worker can have written since the key was opened.
  if (tested.revision !== null && noteOnDisk(record).revision !== tested.revision)
    throw trialChanged();
  if (tested.revision !== null) {
    // The record can move as it is: what is authenticated with a key does not name the slot.
    await store.put(record, saved);
  } else if (noteOnDisk(await store.get(saved)).origin !== tested.origin) {
    // It could never be used again, and would stop every request to the new address.
    await store.delete(saved);
  }
  await store.delete(tried);
}

/** The tried key, if there is one that can be used. */
async function readTried(id: SecretId, session: SessionArea) {
  const opened = await open("secret-trial", id, session);
  if (opened === null || opened.origin === null || opened.value === null) return null;
  const { origin, value, revision, info } = opened;
  return { revision, keyMode: info.keyMode, secret: { origin, value } };
}

/** Moves the tried key and changes the provider, or fails with nothing changed. */
async function replaceSaved(
  { session }: Parts,
  id: SecretId,
  tested: TestedKey,
  changeState: (state: Store) => Promise<void>,
): Promise<void> {
  const [saved, tried] = [recordKey("secret", id), recordKey("secret-trial", id)];
  const key = await readTried(id, session);
  if ((key && key.revision) !== tested.revision) throw trialChanged();
  const forSession = key?.keyMode === "session" ? key : null;
  // Beside the earlier one, which counts until the transaction has ended.
  if (forSession) await addToSession(saved, forSession.revision, forSession.secret, session);
  await inStores(["vault", "state"], "readwrite", async (storeOf) => {
    await moveTrial(storeOf("vault"), id, tested);
    await changeState(storeOf("state"));
  });
  if (forSession) {
    await inSession(session.set({ [saved]: { [forSession.revision]: forSession.secret } }));
  }
  await inSession(session.remove(key && !forSession ? [saved, tried] : tried));
}

const secretsPart = (parts: Parts) => ({
  ...slotPart(parts, "secret"),
  /** Keys that are being tried. Nothing but a connection test may use one. */
  trial: trialPart(parts),

  /**
   * After a test that worked: the key of this test replaces the saved one. False: another key, model
   * or address was entered meanwhile, so nothing has changed. `changeState` runs in the same
   * transaction, so a key never meets the wrong provider.
   */
  keepTrial: async (
    id: SecretId,
    tested: TestedKey,
    changeState: (state: Store) => Promise<void>,
  ): Promise<boolean> => {
    try {
      await parts.queue(() => replaceSaved(parts, id, tested, changeState));
    } catch (error) {
      if (error instanceof StorageError && error.reason === TRIAL_CHANGED) return false;
      throw error;
    }
    await parts.onWrite();
    return true;
  },

  deleteSecret: async (id: SecretId): Promise<void> => {
    const { session, queue, onWrite } = parts;
    const keys = [recordKey("secret", id), recordKey("secret-trial", id)];
    await queue(async () => {
      // The live key first. If a step fails, the record still shows the key, and the user can retry.
      await inSession(session.remove(keys));
      await inStore("vault", "readwrite", async (store) => {
        for (const key of keys) await store.delete(key);
      });
    });
    await onWrite();
  },
});

const voicePart = ({ onWrite, queue }: Parts) => ({
  putVoice: async (voice: VoiceProfile): Promise<void> => {
    await queue(async () => {
      const key = await vaultKeyForWriting();
      await write(VOICE, await seal(key, JSON.stringify(voice), VOICE_CONTEXT));
    });
    await onWrite();
  },
  getVoice: async (): Promise<ReadResult<VoiceProfile>> => {
    const record = parseRecord(sealed, await readRaw(VOICE));
    if (record.status !== "ok") return record;
    const text = await unseal(await readVaultKey(), record.value, VOICE_CONTEXT);
    if (text === null) return { status: "unreadable" };
    const { data } = voiceRecord.safeParse(JSON.parse(text));
    return data ? { status: "ok", value: data } : { status: "unreadable" };
  },
  deleteVoice: async (): Promise<void> => {
    await queue(() => erase(VOICE));
    await onWrite();
  },
});

/** Reading and writing throw `StorageError` if the store itself does not answer. */
export function createVault(options: Options) {
  const parts = { ...options, queue: createQueue() };
  return { ...secretsPart(parts), ...voicePart(parts) };
}

export type Vault = ReturnType<typeof createVault>;
