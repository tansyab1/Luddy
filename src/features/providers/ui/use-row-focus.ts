import { useCallback, useEffect, useRef, useState } from "react";
import type { ProviderType } from "@/shared/messaging/errors";

/** Marks what can get the focus. */
export const ACTIONS = { edit: "edit", add: "add" } as const;

export const headingOf = (provider: ProviderType) => `[data-provider=${provider}] h3`;
export const editOf = (provider: ProviderType) =>
  `[data-provider=${provider}] [data-action=${ACTIONS.edit}]`;
export const ADD = `[data-action=${ACTIONS.add}]`;

/**
 * Where the focus goes after a change of the list. The new list can come before or after the answer,
 * and a row that moves or goes takes the focus with it. So the place is remembered until the user
 * does something else. `version` is new for each list.
 */
export function useRowFocus(version: unknown) {
  const root = useRef<HTMLDivElement>(null);
  const target = useRef<string | null>(null);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (request > 0 && target.current) {
      root.current?.querySelector<HTMLElement>(target.current)?.focus();
    }
  }, [request]);
  useEffect(() => {
    if (target.current && document.activeElement === document.body) {
      root.current?.querySelector<HTMLElement>(target.current)?.focus();
    }
  }, [version]);

  const focusOn = useCallback((selector: string) => {
    target.current = selector;
    setRequest((count) => count + 1);
  }, []);
  const forget = useCallback(() => {
    target.current = null;
  }, []);
  return { root, focusOn, forget };
}
