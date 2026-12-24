/** So that a page that is never idle still gets its triggers. */
const LATEST_MS = 1_000;
/** Leaves the rest of the idle time to the page. */
const RESERVE_MS = 2;

/** Runs the steps of `work` while the browser has nothing else to do. Returns how to stop it. */
export function runWhenIdle(work: Iterator<unknown>, onEnd: () => void): () => void {
  let id = 0;
  const run = (deadline: IdleDeadline) => {
    // One step at least each time, or it would never end.
    do {
      if (work.next().done) return onEnd();
    } while (deadline.timeRemaining() > RESERVE_MS);
    plan();
  };
  const plan = () => (id = requestIdleCallback(run, { timeout: LATEST_MS }));
  plan();
  return () => cancelIdleCallback(id);
}
