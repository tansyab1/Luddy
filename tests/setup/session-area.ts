/** Stands in for `chrome.storage.session`: it copies as JSON does, and a test can make it fail. */
import type { SessionArea } from "@/shared/storage/session-area";

export function createFakeSessionArea() {
  let stored: Readonly<Record<string, unknown>> = {};
  let isBroken = false;
  const answer = <T>(work: () => T): Promise<T> =>
    // Chrome answers later, so two callers can overlap.
    new Promise((resolve, reject) => {
      setTimeout(() => {
        if (isBroken) reject(new Error("QUOTA_BYTES quota exceeded: made-up text"));
        else resolve(work());
      }, 0);
    });
  const area: SessionArea = {
    get: (keys) =>
      answer(() => {
        const wanted = keys === null ? Object.keys(stored) : [keys].flat();
        return structuredClone(
          Object.fromEntries(Object.entries(stored).filter(([key]) => wanted.includes(key))),
        );
      }),
    set: (items) =>
      answer(() => {
        stored = { ...stored, ...(JSON.parse(JSON.stringify(items)) as object) };
      }),
    remove: (keys) =>
      answer(() => {
        const gone = [keys].flat();
        stored = Object.fromEntries(Object.entries(stored).filter(([key]) => !gone.includes(key)));
      }),
  };
  return {
    area,
    contents: () => stored,
    /** Everything fails from now on, as when the area is full. */
    break: () => {
      isBroken = true;
    },
    /** What Chrome does when it closes. */
    clear: () => {
      stored = {};
    },
  };
}
