import { StorageError } from "./database";
import { areWritesStopped } from "./write-stop";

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

export type GuardedArea = SessionArea &
  Readonly<{
    /** Removes everything, also what this version does not know. Stop the writes first. */
    erase: () => Promise<void>;
  }>;

/** The area as all parts of the worker share it. While writes are stopped, nothing can be put in. */
export function guardedArea(area: SessionArea): GuardedArea {
  let writing: readonly Promise<unknown>[] = [];
  const set: SessionArea["set"] = async (items) => {
    if (areWritesStopped()) throw new StorageError("WritesStopped");
    const write = area.set(items);
    writing = [...writing, write];
    try {
      await write;
    } finally {
      writing = writing.filter((other) => other !== write);
    }
  };
  return {
    get: (keys) => area.get(keys),
    set,
    remove: (keys) => area.remove(keys),
    erase: async () => {
      // One that has begun may end after the removal, so it is waited for.
      await Promise.allSettled(writing);
      const keys = Object.keys(await inSession(area.get(null)));
      await inSession(area.remove(keys));
    },
  };
}
