/** "Use selection in Luddy" in Chrome's right-click menu (FR-18, FR-24). */
import { PASTED_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import { panel } from "@/shared/i18n/en/panel";
import { isMessagingPath, parseAddress } from "@/shared/lib/address";
import type { Logger } from "@/shared/lib/logger";
import { cutAt } from "@/shared/lib/text-budget";
import { visibleText } from "@/shared/lib/visible-text";
import type { Incoming } from "@/shared/messaging/contracts";
import type { SessionStore } from "@/shared/storage/session-store";
import type { StateRepository } from "@/shared/storage/state-repository";

export const SELECTION_MENU_ID = "use-selection";
const LINKEDIN_ORIGIN = "https://www.linkedin.com";

type Click = chrome.contextMenus.OnClickData;
type Tab = chrome.tabs.Tab;
type Options = Readonly<{
  openPanel: (tabId: number) => Promise<void>;
  state: Pick<StateRepository, "consentStatus" | "readSettings">;
  session: Pick<SessionStore, "putIncoming">;
  logger: Pick<Logger, "log">;
  hasInPage: boolean;
}>;

/** Chrome keeps the item. It refuses a second one with the same name, so the old one goes first. */
export function registerSelectionMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create(
      {
        id: SELECTION_MENU_ID,
        title: panel.useSelection,
        contexts: ["selection"],
        documentUrlPatterns: LINKEDIN_ACCESS.origins,
      },
      // Read, so that Chrome does not report it as an error that nobody looked at.
      () => void chrome.runtime.lastError,
    );
  });
}

/** The click does not pass the gate, so consent and mode are asked for here. */
async function isAllowed({ state, hasInPage }: Options): Promise<boolean> {
  if ((await state.consentStatus()) !== "given") return false;
  const settings = await state.readSettings();
  const mode = settings.status === "ok" ? settings.value.mode : null;
  return mode === "side-panel" || (mode === "in-page" && hasInPage);
}

/**
 * Where the text came from. LinkedIn changes the address without loading a page, so all that Chrome
 * tells counts. It may leave out every address: then the note beside the text is the safeguard.
 */
function placeOf(click: Click, tab: Tab): "public" | "private" | "elsewhere" {
  const named = [click.pageUrl, tab.url].filter(Boolean).map(parseAddress);
  if (named.some((one) => one?.origin !== LINKEDIN_ORIGIN)) return "elsewhere";
  // A frame of another site may stand in LinkedIn's page. Only its path is looked at.
  const all = [...named, parseAddress(click.frameUrl)];
  return all.some((one) => one && isMessagingPath(one.pathname)) ? "private" : "public";
}

function incomingFrom(click: Click, tab: Tab): Omit<Incoming, "incomingId"> | null {
  const place = placeOf(click, tab);
  if (place === "elsewhere") return null;
  if (place === "private") return { tab: "draft", source: null };
  const text = cutAt(visibleText(click.selectionText ?? ""), PASTED_TEXT_MAX_CHARS);
  if (text.trim() === "") return null;
  const rest = { target: null, comments: [], isShortened: false, hasMedia: false };
  return { tab: "draft", source: { origin: "selection", text, ...rest } };
}

/**
 * Opens the panel and puts the text into it. Chrome opens the panel only in the same call as the
 * click, so nothing may be waited for before that. The panel then also says what is missing.
 */
export const createSelectionMenu =
  (options: Options) =>
  async (click: Click, tab?: Tab): Promise<void> => {
    if (click.menuItemId !== SELECTION_MENU_ID || tab?.id === undefined) return;
    // If it does not open, the text waits: the user can open the panel from the toolbar.
    options.openPanel(tab.id).catch(() => undefined);
    try {
      if (!(await isAllowed(options))) return;
      const incoming = incomingFrom(click, tab);
      if (incoming) await options.session.putIncoming(tab.id, incoming);
    } catch {
      await options.logger.log({ event: "message_failed", code: "E9" });
    }
  };
