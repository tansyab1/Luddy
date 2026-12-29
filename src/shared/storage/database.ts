/**
 * Luddy's one database. It belongs to the extension's origin, so a page process cannot open it
 * (ADR-0003). Only worker code may import this folder.
 */
import { areWritesStopped } from "./write-stop";

export const DATABASE_NAME = "luddy";

/** Every store with every kind of record in it. Deleting everything relies on this list. */
export const STORES = {
  // "-trial": what a connection test tries. It replaces the record without "-trial" if it works.
  state: ["settings", "provider", "provider-trial", "consent", "activation", "usage"],
  vault: ["vault-key", "secret", "secret-trial", "voice"],
} as const;

export type StoreName = keyof typeof STORES;
export type RecordKind = (typeof STORES)[StoreName][number];

/** The only way to make a key, so that no record can have a kind that is not in the list. */
export const recordKey = (kind: RecordKind, ...parts: readonly string[]): string =>
  [kind, ...parts].join(":");

/** All records of one kind that have further parts in their key. `;` follows `:` in the alphabet. */
export const allOfKind = (kind: RecordKind): IDBKeyRange =>
  IDBKeyRange.bound(`${kind}:`, `${kind};`, false, true);

/** Reading or writing failed. It names the kind of failure and never holds stored data. */
export class StorageError extends Error {
  override readonly name = "StorageError";

  constructor(readonly reason: string) {
    super(`Luddy's storage failed: ${reason}`);
  }
}

/** What was tested is not what is being tried any more, so nothing of the test may be kept. */
export const TRIAL_CHANGED = "TrialChanged";
export const trialChanged = () => new StorageError(TRIAL_CHANGED);

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new StorageError("UnknownError"));
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new StorageError("AbortError"));
  });

const storeNames = Object.keys(STORES) as StoreName[];

/**
 * Asks for no version, so that an older release can still open the database after a rollback. A
 * database without all stores, for example one that a new release extends, is completed first.
 */
async function openDatabase(version?: number): Promise<IDBDatabase> {
  const request = indexedDB.open(DATABASE_NAME, version);
  request.onupgradeneeded = () => {
    const { objectStoreNames } = request.result;
    const missing = storeNames.filter((name) => !objectStoreNames.contains(name));
    for (const name of missing) request.result.createObjectStore(name);
  };
  const database = await settled(request);
  if (storeNames.every((name) => database.objectStoreNames.contains(name))) return database;
  const nextVersion = database.version + 1;
  database.close();
  return openDatabase(nextVersion);
}

const promised = (store: IDBObjectStore) => ({
  get: (key: string): Promise<unknown> => settled(store.get(key)),
  getAll: (range?: IDBKeyRange): Promise<unknown[]> => settled(store.getAll(range)),
  put: async (value: unknown, key: string): Promise<void> => {
    await settled(store.put(value, key));
  },
  delete: (key: string | IDBKeyRange): Promise<void> => settled(store.delete(key)),
});

export type Store = ReturnType<typeof promised>;

const withoutData = (error: unknown) =>
  error instanceof DOMException ? new StorageError(error.name) : error;

/**
 * Strict waits for the disk: a withdrawn consent must not come back after a power cut. All that uses
 * the same store waits too, a second and more on a busy disk. Relaxed is for what may get lost then.
 */
type Durability = "strict" | "relaxed";

/**
 * Runs `work` in one transaction, also over both stores: all of its changes are written, or none. `work` may wait only for
 * the store, because Chrome ends a transaction that waits for anything else. A connection lives as
 * long as its transaction, so nothing here can be out of date or stand in the way of a deletion.
 */
export async function inStores<T>(
  names: readonly StoreName[],
  mode: "readonly" | "readwrite",
  work: (storeOf: (name: StoreName) => Store) => Promise<T>,
  durability: Durability = "strict",
): Promise<T> {
  let database: IDBDatabase | undefined;
  try {
    database = await openDatabase();
    // After opening, because a deletion may have begun in the meantime.
    if (mode === "readwrite" && areWritesStopped()) throw new StorageError("WritesStopped");
    const transaction = database.transaction(names, mode, { durability });
    const undo = (error: unknown) => {
      // Chrome has already ended a transaction whose own request failed.
      if (!transaction.error) transaction.abort();
      throw error;
    };
    const [result] = await Promise.all([
      work((name) => promised(transaction.objectStore(name))).catch(undo),
      finished(transaction),
    ]);
    return result;
  } catch (error) {
    throw withoutData(error);
  } finally {
    database?.close();
  }
}

export const inStore = <T>(
  name: StoreName,
  mode: "readonly" | "readwrite",
  work: (store: Store) => Promise<T>,
  durability?: Durability,
): Promise<T> => inStores([name], mode, (storeOf) => work(storeOf(name)), durability);

/**
 * Deletes the whole database. Chrome waits until the transactions that run have ended. Stop the
 * writes first. A later look at it makes an empty one.
 */
export async function eraseDatabase(): Promise<void> {
  try {
    await settled(indexedDB.deleteDatabase(DATABASE_NAME));
  } catch (error) {
    throw withoutData(error);
  }
}
