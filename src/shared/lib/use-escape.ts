import { type RefObject, useEffect, useRef } from "react";

/**
 * Calls `onEscape` for the Esc key inside an element, and nothing around it learns of the key: the
 * card in LinkedIn's page would fold too.
 */
export function useEscape(element: RefObject<HTMLElement | null>, onEscape: () => void): void {
  const listener = useRef(onEscape);
  useEffect(() => {
    listener.current = onEscape;
  });
  useEffect(() => {
    const target = element.current;
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      listener.current();
    };
    target?.addEventListener("keydown", leave);
    return () => target?.removeEventListener("keydown", leave);
  }, [element]);
}
