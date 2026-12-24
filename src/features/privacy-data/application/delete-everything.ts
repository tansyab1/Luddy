import type { WorkerServices } from "@/shared/messaging/gate";
import type { GuardedArea } from "@/shared/storage/session-area";

type Options = Readonly<{
  state: Pick<WorkerServices["state"], "readConsent" | "deleteConsent">;
  session: Pick<GuardedArea, "erase">;
  eraseDatabase: () => Promise<void>;
  /** From `stop` on, nothing that is still at work can store anything, until `allow`. */
  writes: Readonly<{ stop: () => void; allow: () => void }>;
  /** Tells the open pages that the data has gone. */
  tell: () => Promise<void>;
  /** Ends when Chrome starts no script of Luddy in a page any more. */
  removeTrigger: () => Promise<void>;
  /** Gives up every site access that the user has given. */
  giveUpAccess: () => Promise<void>;
}>;

async function erase({ session, eraseDatabase, writes }: Options): Promise<void> {
  writes.stop();
  try {
    await session.erase();
    await eraseDatabase();
  } catch (error) {
    // The rest is still there, and the user must be able to delete it one by one.
    writes.allow();
    throw error;
  }
}

/**
 * Deletes everything in the order of architecture §6. Each step can be repeated, so after a failure
 * the user can simply try again. Consent goes first: with it jobs stop and the page elements go, so
 * whatever fails later, Luddy is off.
 */
export function createDeleteEverything(options: Options) {
  const { state, tell, removeTrigger, giveUpAccess } = options;
  const run = async () => {
    if ((await state.readConsent()).status !== "missing") await state.deleteConsent();
    await removeTrigger();
    await erase(options);
    await tell();
    // Last, because Chrome names the tabs that must hear of it only with this access.
    await giveUpAccess();
  };
  let running: Promise<void> | null = null;
  /** Two pages can ask at the same time. Both get the end of the same run. */
  return (): Promise<void> => {
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  };
}
