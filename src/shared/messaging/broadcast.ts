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
}>;

/** Chrome reports an error if no page is open that listens. That is the normal case. */
const ignore = () => undefined;

/**
 * Tells every open screen to ask for the state again. The signal itself says nothing, because a page
 * script gets it too (RS-03). It never fails, and it does not wait for the screens.
 */
export const createBroadcast =
  ({ api, hasInPage }: Options) =>
  async (): Promise<void> => {
    api.runtime.sendMessage(SIGNAL).catch(ignore);
    if (!hasInPage) return;
    // Without access to LinkedIn, Chrome lists no tab. Then no page script runs either.
    const tabs = await api.tabs.query({ url: LINKEDIN_TABS }).catch(() => []);
    for (const { id } of tabs) {
      if (id !== undefined) api.tabs.sendMessage(id, SIGNAL).catch(ignore);
    }
  };
