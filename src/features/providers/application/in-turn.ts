/**
 * Changes of the provider setup run one after the other. Each one takes several steps over two
 * stores, and two setup pages can be open: between the steps of one change, another must not begin.
 */

/** Longer than any change takes. Work that never ends must not stop every later change. */
export const TURN_MAX_MS = 5_000;

/** Waits until `work` has ended, well or not, or has had its time. */
async function ended(work: Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, TURN_MAX_MS);
  });
  // The caller gets a failure. The next one must run all the same.
  await Promise.race([work.catch(() => undefined), limit]);
  clearTimeout(timer);
}

export function createTurns() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const result = last.then(work);
    last = last.then(() => ended(result));
    return result;
  };
}

/** One for the whole worker. Never wait for the network in here. */
export const inSetupTurn = createTurns();
