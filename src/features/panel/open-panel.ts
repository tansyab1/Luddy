import type { RequestFrom } from "@/shared/messaging/contracts";
import type { SessionStore } from "@/shared/storage/session-store";

type Request = Pick<RequestFrom<"page", "page.open-panel">, "tab" | "source">;

/**
 * Hands the text of a page to the panel beside it, which the gate has opened already. Nothing is
 * sent. The page cannot say that the user has chosen the text, so the origin is not taken from it.
 */
export const openPanelWith =
  (session: Pick<SessionStore, "putIncoming">) =>
  (tabId: number, { tab, source }: Request): Promise<void> =>
    session.putIncoming(tabId, { tab, source: { ...source, origin: "page" } });
