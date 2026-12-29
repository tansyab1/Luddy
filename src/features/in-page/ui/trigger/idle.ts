/** So that a page that is never idle still gets its triggers. */
const LATEST_MS = 1_000;
/** Leaves the rest of the idle time to the page. */
const RESERVE_MS = 2;
/**
 * A browser that is never idle calls only when the wait has run out, and then gives no time at all.
 * One step for each wait would take many seconds, so this much is taken: far less than one frame.
 */
const LATE_SLICE_MS = 5;

/** Runs the steps of `work` while the browser has nothing else to do. Returns how to stop it. */
export function runWhenIdle(work: Iterator<unknown>, onEnd: () => void): () => void {
  let id = 0;
  const run = (deadline: IdleDeadline) => {
    const start = performance.now();
    const hasTime = () =>
      deadline.didTimeout
        ? performance.now() - start < LATE_SLICE_MS
        : deadline.timeRemaining() > RESERVE_MS;
    // One step at least each time, or it would never end.
    do {
      if (work.next().done) return onEnd();
    } while (hasTime());
    plan();
  };
  const plan = () => (id = requestIdleCallback(run, { timeout: LATEST_MS }));
  plan();
  return () => cancelIdleCallback(id);
}
