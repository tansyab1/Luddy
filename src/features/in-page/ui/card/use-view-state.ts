import { useCallback, useEffect, useRef, useState } from "react";
import { ask, onStateChanged } from "@/shared/messaging/client";
import type { ResponseData } from "@/shared/messaging/contracts";

type ViewState = ResponseData<"page.view-state">;
type Answered = Readonly<{
  data: ViewState | null;
  hasFailed: boolean;
  /** The opening that this is an answer for. */
  visit: number;
  isOld: boolean;
}>;
type View = Readonly<{
  /** The last good answer. The drafts of the user stay on the screen when a later one fails. */
  data: ViewState | null;
  hasFailed: boolean;
  /** Something may have changed. Until the answer is there, nothing may be sent (RS-03). */
  isAsking: boolean;
  askAgain: () => void;
}>;

/** What the worker says about the destination. Asked at each opening and after each change. */
export function useViewState(visit: number, isOpen: boolean): View {
  const [view, setView] = useState<Answered>({
    data: null,
    hasFailed: false,
    visit: 0,
    isOld: true,
  });
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++lastRequest.current;
    const answer = await ask("page.view-state", {});
    // A slow answer must not replace a newer one.
    if (request !== lastRequest.current) return;
    setView((before) => ({
      data: answer.ok ? answer.data : before.data,
      hasFailed: !answer.ok,
      visit,
      isOld: false,
    }));
  }, [visit]);
  const askAgain = useCallback(() => {
    setView((before) => ({ ...before, isOld: true }));
    void load();
  }, [load]);

  useEffect(() => {
    if (!isOpen) return;
    void load();
    // A tab in the background may have missed the signal. The only listener on the page's document,
    // and only while a card is open.
    const askWhenShown = () => {
      if (document.visibilityState === "visible") askAgain();
    };
    document.addEventListener("visibilitychange", askWhenShown);
    return () => document.removeEventListener("visibilitychange", askWhenShown);
  }, [isOpen, load, askAgain]);
  useEffect(() => onStateChanged(askAgain), [askAgain]);

  const { data, hasFailed, isOld } = view;
  return { data, hasFailed, isAsking: isOld || view.visit !== visit, askAgain };
}
