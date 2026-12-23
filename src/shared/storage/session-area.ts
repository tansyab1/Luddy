import { StorageError } from "./database";

/** The part of `chrome.storage.session` that Luddy uses. Chrome keeps it in memory only. */
export type SessionArea = Readonly<{
  get: (keys: string | string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
}>;

/** Chrome's own error can quote what was stored, so it is replaced. */
export const inSession = <T>(work: Promise<T>): Promise<T> =>
  work.catch(() => {
    throw new StorageError("SessionStorage");
  });
