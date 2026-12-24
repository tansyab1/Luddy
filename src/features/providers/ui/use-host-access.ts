import { useCallback, useEffect, useState } from "react";
import { parseAddress } from "@/shared/lib/address";

const patternOf = (baseUrl: string) => `${parseAddress(baseUrl)?.origin ?? ""}/*`;

/** For which addresses Chrome has given no access. It can be taken back in Chrome's own settings. */
export function useHostAccess(addresses: readonly string[]) {
  const [missing, setMissing] = useState<readonly string[]>([]);
  const key = JSON.stringify(addresses);

  const check = useCallback(async () => {
    const all = JSON.parse(key) as string[];
    const has = await Promise.all(
      all.map((one) =>
        // Without an answer nothing is said: a request finds out for itself.
        chrome.permissions.contains({ origins: [patternOf(one)] }).catch(() => true),
      ),
    );
    setMissing(all.filter((_, index) => !has[index]));
  }, [key]);

  useEffect(() => {
    const listener = () => void check();
    listener();
    const { onAdded, onRemoved } = chrome.permissions;
    onAdded.addListener(listener);
    onRemoved.addListener(listener);
    return () => {
      onAdded.removeListener(listener);
      onRemoved.removeListener(listener);
    };
  }, [check]);

  /** Only in the call of a click. True: the user agreed. */
  const allow = async (baseUrl: string): Promise<boolean> => {
    const asked = chrome.permissions.request({ origins: [patternOf(baseUrl)] });
    const isAllowed = await asked.catch(() => false);
    await check();
    return isAllowed;
  };
  return { isMissing: (baseUrl: string) => missing.includes(baseUrl), allow };
}
