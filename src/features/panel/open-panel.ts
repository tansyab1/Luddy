import type { RequestFrom } from "@/shared/messaging/contracts";
import type { SessionStore } from "@/shared/storage/session-store";

type Request = Pick<RequestFrom<"page", "page.open-panel">, "tab" | "source">;

/**
 * Hands the text of a page to the panel beside it, which the gate has opened already. Nothing is
 * sent. Text that the user has selected keeps its note about private text (ux-spec §6.4). A page that
 * lies about that can only bring the note, so any other origin counts as the page's.
 */
export const openPanelWith =
  (session: Pick<SessionStore, "putIncoming">) =>
  (tabId: number, { tab, source }: Request): Promise<void> =>
    session.putIncoming(tabId, {
      tab,
      source: { ...source, origin: source.origin === "selection" ? "selection" : "page" },
    });
