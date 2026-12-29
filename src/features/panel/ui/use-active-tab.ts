import { useCallback, useEffect, useRef, useState } from "react";

type ActiveTab =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; tabId: number }>
  | Readonly<{ status: "error" }>;

/**
 * The browser tab beside this panel. Only its number is used: Chrome gives the address only for
 * sites that the user has opened to Luddy.
 */
export function useActiveTab(): ActiveTab & Readonly<{ askAgain: () => void }> {
  const [tab, setTab] = useState<ActiveTab>({ status: "loading" });
  const lastRequest = useRef(0);

  const askAgain = useCallback(() => {
    const request = ++lastRequest.current;
    const use = (tabId: number | undefined) => {
      // A slow answer must not replace a newer one.
      if (request !== lastRequest.current) return;
      setTab(tabId === undefined ? { status: "error" } : { status: "ready", tabId });
    };
    // The panel belongs to one window, so a tab of another window does not count.
    chrome.tabs.query({ active: true, currentWindow: true }).then(
      ([active]) => use(active?.id),
      () => use(undefined),
    );
  }, []);

  useEffect(() => {
    askAgain();
    chrome.tabs.onActivated.addListener(askAgain);
    return () => chrome.tabs.onActivated.removeListener(askAgain);
  }, [askAgain]);

  return { ...tab, askAgain };
}
