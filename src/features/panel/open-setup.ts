import type { RequestFrom } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { SessionStore } from "@/shared/storage/session-store";

type SetupRoute = RequestFrom<"page", "page.open-setup">["route"];

const APP_PATH = "/app.html";

/** The setup, if it is open in a tab. Asking for tabs by address would need another permission. */
async function openTab() {
  const start = chrome.runtime.getURL(APP_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["TAB"],
  });
  return contexts.find(({ documentUrl }) => documentUrl?.split("#")[0] === start);
}

/** False: there is none, or it was closed at this moment. */
async function reuseTab(url: string): Promise<boolean> {
  const open = await openTab();
  if (!open) return false;
  const { tabId, windowId, documentUrl } = open;
  try {
    // The same address again would throw away what the user has typed there.
    await chrome.tabs.update(tabId, { active: true, ...(documentUrl !== url && { url }) });
    await chrome.windows.update(windowId, { focused: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Brings the setup to the front for a page. `route` is one of the fixed names of the contract, never
 * an address. LinkedIn's scripts could ask for it without the user, so it happens in the same tab
 * and only a few times a minute.
 */
export const openSetup =
  (session: Pick<SessionStore, "takeSetupSlot">) =>
  async (route: SetupRoute): Promise<void> => {
    if (!(await session.takeSetupSlot())) {
      throw new AppFailure({ code: "policy", reason: "rate_limited" });
    }
    const url = chrome.runtime.getURL(`${APP_PATH}#/${route}`);
    if (!(await reuseTab(url))) await chrome.tabs.create({ url });
  };
