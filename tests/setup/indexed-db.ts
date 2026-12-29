/** A new, empty IndexedDB for a test, and a way to look at it and damage it past Luddy's own code. */
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { vi } from "vitest";
import { DATABASE_NAME, inStore, type StoreName } from "@/shared/storage/database";
import { allowWrites } from "@/shared/storage/write-stop";

/** Also undoes a deletion of everything, as a new installation would. */
export const useEmptyDatabase = () => {
  allowWrites();
  vi.stubGlobal("indexedDB", new IDBFactory());
};

/** Every call to the database fails from now on, as with a full disk or a damaged profile. */
export const breakDatabase = (reason = "UnknownError") => {
  const fail = () => {
    throw new DOMException("made up", reason);
  };
  vi.stubGlobal("indexedDB", { open: fail, deleteDatabase: fail });
};

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error(`the test could not read: ${request.error?.name}`));
  });

/** Opens the database without Luddy's code, which would add missing stores. */
export async function storeNamesInDatabase(): Promise<string[]> {
  const database = await settled(indexedDB.open(DATABASE_NAME));
  const names = [...database.objectStoreNames];
  database.close();
  return names;
}

export async function rawRecords(name: StoreName): Promise<Record<string, unknown>> {
  await inStore(name, "readonly", (store) => store.get("any"));
  const database = await settled(indexedDB.open(DATABASE_NAME));
  const store = database.transaction(name).objectStore(name);
  const [keys, values] = await Promise.all([settled(store.getAllKeys()), settled(store.getAll())]);
  database.close();
  return Object.fromEntries(keys.map((key, index) => [key as string, values[index] as unknown]));
}

export const putRaw = (name: StoreName, key: string, value: unknown) =>
  inStore(name, "readwrite", (store) => store.put(value, key));
