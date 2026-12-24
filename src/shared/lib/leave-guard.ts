/**
 * Work on a page that would be lost if the user left it. The page says so while it is true, and the
 * frame of the app page asks before it shows another one. Closing the tab makes Chrome ask.
 */
import { useEffect } from "react";

let guards = 0;

export const hasUnsavedWork = (): boolean => guards > 0;

export function useUnsavedWork(isUnsaved: boolean): void {
  useEffect(() => {
    if (!isUnsaved) return;
    const stop = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Chrome before 119 asks only for this.
      event.returnValue = true;
    };
    guards += 1;
    window.addEventListener("beforeunload", stop);
    return () => {
      guards -= 1;
      window.removeEventListener("beforeunload", stop);
    };
  }, [isUnsaved]);
}
