import { useEffect, useState } from "react";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";

/** Whether Chrome gives Luddy access to linkedin.com now. Null until Chrome has answered. */
export function useLinkedInAccess(): boolean | null {
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  useEffect(() => {
    if (!HAS_IN_PAGE) return;
    const check = () =>
      void chrome.permissions.contains(LINKEDIN_ACCESS).then(setHasAccess, () => undefined);
    check();
    const { onAdded, onRemoved } = chrome.permissions;
    onAdded.addListener(check);
    onRemoved.addListener(check);
    return () => {
      onAdded.removeListener(check);
      onRemoved.removeListener(check);
    };
  }, []);
  return hasAccess;
}
