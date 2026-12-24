import type { Worker } from "@playwright/test";

/** Chrome's own events. A test cannot click in the right-click menu. */
export type Dispatched = Readonly<{ dispatch: (...values: unknown[]) => void }>;
export const useSelection = (worker: Worker, address: string, selectionText: string) =>
  worker.evaluate(
    async ([pageUrl, text]) => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const click = { menuItemId: "use-selection", pageUrl, selectionText: text };
      const clicked = chrome.contextMenus.onClicked as unknown as Dispatched;
      clicked.dispatch(click, { ...tab, url: pageUrl });
    },
    [address, selectionText] as const,
  );
