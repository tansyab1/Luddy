/**
 * How many messages LinkedIn's pages can send, so that a script there cannot keep Luddy's worker
 * busy. A user who clicks as fast as possible stays far below. Counted in memory, because the side
 * panel opens only if nothing is waited for before it. A worker that starts again counts from zero.
 */
export const TAB_MESSAGES_PER_MINUTE = 240;
export const PAGE_MESSAGES_PER_MINUTE = 1_200;
const MINUTE_MS = 60_000;

type Counted = Readonly<{ since: number; all: number; tabs: ReadonlyMap<number, number> }>;

/** The returned function counts one message of this tab. False: refuse it. */
export function createPageRate(now: () => number = Date.now): (tabId: number) => boolean {
  let counted: Counted = { since: -Infinity, all: 0, tabs: new Map() };
  return (tabId) => {
    const time = now();
    const age = time - counted.since;
    if (age < 0 || age >= MINUTE_MS) counted = { since: time, all: 0, tabs: new Map() };
    const { since, all, tabs } = counted;
    const ofTab = tabs.get(tabId) ?? 0;
    if (all >= PAGE_MESSAGES_PER_MINUTE || ofTab >= TAB_MESSAGES_PER_MINUTE) return false;
    counted = { since, all: all + 1, tabs: new Map([...tabs, [tabId, ofTab + 1]]) };
    return true;
  };
}
