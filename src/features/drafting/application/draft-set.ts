/** What a screen may do with the drafts that are stored for its tab. */
import { isUuid } from "@/shared/lib/uuid";
import type { RequestFrom } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { WorkerEvents } from "@/shared/messaging/worker-events";
import type { SessionStore } from "@/shared/storage/session-store";

type Options = Readonly<{
  session: Pick<SessionStore, "updateWorkspace" | "saveEdit" | "discardWorkspace" | "readIncoming">;
  events: Pick<WorkerEvents, "publish">;
}>;
type Use = Pick<RequestFrom<"page", "draft.used">, "setId" | "how">;
type Edit = Pick<RequestFrom<"page", "workspace.save-edit">, "setId" | "draftId" | "text">;

/** The drafts were replaced or discarded, or they belong to another tab. */
export const unknownDraft = () => new AppFailure({ code: "E9", reason: "unknown_draft" });

export const manageDraftSet = ({ session, events }: Options) => ({
  /** A set counts once, with its first use (RS-15). */
  use: async (tabId: number, { setId, how }: Use): Promise<void> => {
    if (!isUuid(setId)) throw unknownDraft();
    let isFirst = false;
    const isKnown = await session.updateWorkspace(tabId, (workspace) => {
      const { draftSet } = workspace;
      if (draftSet?.setId !== setId) return null;
      isFirst = !draftSet.isUsed;
      return { ...workspace, draftSet: { ...draftSet, isUsed: true } };
    });
    if (!isKnown) throw unknownDraft();
    if (isFirst) await events.publish({ type: "draft.used", setId, how });
  },
  saveEdit: async (tabId: number, { setId, draftId, text }: Edit): Promise<void> => {
    if (!(await session.saveEdit(tabId, { setId, draftId, text }))) throw unknownDraft();
  },
  /** Deletes the drafts. Findings, and text that waits for this tab, are not drafts and stay. */
  discard: async (tabId: number): Promise<void> => {
    const hasIncoming = (await session.readIncoming(tabId)) !== null;
    const isKept = await session.updateWorkspace(tabId, (workspace) =>
      workspace.research !== null || hasIncoming ? { ...workspace, draftSet: null } : null,
    );
    if (!isKept && !hasIncoming) await session.discardWorkspace(tabId);
  },
});
