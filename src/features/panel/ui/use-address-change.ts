import { useEffect } from "react";

/**
 * Calls `onChange` when another page comes into this browser tab, also without a page load (R-024).
 * Chrome says so with an address on sites that Luddy has access to. `isKnownPage`: there was one of
 * those before, so a load without an address counts too. Other pages are none of Luddy's business.
 */
export function useAddressChange(tabId: number, isKnownPage: boolean, onChange: () => void): void {
  useEffect(() => {
    const listen = (changedId: number, { url, status }: chrome.tabs.OnUpdatedInfo) => {
      const isOther = url !== undefined || (isKnownPage && status === "complete");
      if (changedId === tabId && isOther) onChange();
    };
    chrome.tabs.onUpdated.addListener(listen);
    return () => chrome.tabs.onUpdated.removeListener(listen);
  }, [tabId, isKnownPage, onChange]);
}
