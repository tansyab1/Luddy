import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * Who takes the focus next (accessibility §3). `cancel`: the user has just started a request.
 * `outcome`: Cancel had the focus when it went away.
 */
export type FocusPlan = RefObject<"cancel" | "outcome" | null>;

export const useFocusPlan = (): FocusPlan => useRef<"cancel" | "outcome" | null>(null);

/** Takes the focus when this element appears, if the plan says so. */
export function useOutcomeFocus<E extends HTMLElement>(planRef: FocusPlan) {
  const element = useRef<E>(null);
  useLayoutEffect(() => {
    if (planRef.current === "outcome") element.current?.focus();
    planRef.current = null;
  }, [planRef]);
  return element;
}

/** For Cancel: takes the focus after a start, and passes it on when it goes away with it. */
export function useCancelFocus(planRef: FocusPlan) {
  const element = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const cancel = element.current;
    if (planRef.current === "cancel") cancel?.focus();
    planRef.current = null;
    return () => {
      // Runs before React removes the button. In LinkedIn's page Luddy has its own root, and
      // `document` would only name the element around it.
      const root = cancel?.getRootNode() as Document | ShadowRoot | undefined;
      if (cancel && root?.activeElement === cancel) planRef.current = "outcome";
    };
  }, [planRef]);
  return element;
}
