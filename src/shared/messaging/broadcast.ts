import type { z } from "zod";
import type { stateChanged } from "./contracts";

const LINKEDIN_TABS = "https://www.linkedin.com/*";
const SIGNAL: z.infer<typeof stateChanged> = { v: 1, type: "state.changed" };

type Options = Readonly<{
  api: Readonly<{
    runtime: Pick<typeof chrome.runtime, "sendMessage">;
    tabs: Pick<typeof chrome.tabs, "query" | "sendMessage">;
  }>;
  hasInPage: boolean;
  /** For a change of access: without it Chrome no longer says which tabs show LinkedIn. */
  isToEveryTab?: boolean;
}>;

/** Chrome reports an error if no page is open that listens. That is the normal case. */
const ignore = () => undefined;

/**
 * Tells every open screen to ask for the state again. The signal itself says nothing, because a page
 * script gets it too (RS-03). It never fails, and it does not wait for the screens.
 */
export const createBroadcast =
  ({ api, hasInPage, isToEveryTab = false }: Options) =>
  async (): Promise<void> => {
    api.runtime.sendMessage(SIGNAL).catch(ignore);
    if (!hasInPage) return;
    const filter = isToEveryTab ? {} : { url: LINKEDIN_TABS };
    const tabs = await api.tabs.query(filter).catch(() => []);
    for (const { id } of tabs) {
      if (id !== undefined) api.tabs.sendMessage(id, SIGNAL).catch(ignore);
    }
  };
