/**
 * Keeps a deletion of everything final (NR-118). Work that has begun before it, such as a request, an
 * edit on its way or a change of the setup with several steps, must not store anything after it.
 *
 * This one thing is remembered in the worker, and that is enough: unfinished work ends with the
 * worker, and the next one finds no consent, so the gate lets nothing in.
 */
let isStopped = false;

export const stopWrites = (): void => {
  isStopped = true;
};
/** The user has agreed again, or the deletion has failed and the data is still there. */
export const allowWrites = (): void => {
  isStopped = false;
};
export const areWritesStopped = (): boolean => isStopped;

let deletions: readonly Promise<unknown>[] = [];

/** `deletion` is running: agreeing waits for its end, whatever that is. */
export async function duringDeletion(deletion: Promise<void>): Promise<void> {
  deletions = [...deletions, deletion];
  try {
    await deletion;
  } finally {
    deletions = deletions.filter((one) => one !== deletion);
  }
}

/**
 * For a user who agrees in one tab while another one deletes everything. Allowing writes at that
 * moment would let the work that is being stopped store something again.
 */
export async function deletionsEnded(): Promise<void> {
  while (deletions.length > 0) await Promise.allSettled(deletions);
}
