import { useCallback, useEffect, useRef } from "react";
import { ask } from "@/shared/messaging/client";

/** R-033 */
const SAVE_AFTER_MS = 500;

type Edit = Readonly<{ setId: string; draftId: string; text: string }>;
type Waiting = Readonly<{ timer: ReturnType<typeof setTimeout>; send: () => void }>;

/** Stores what the user typed in a draft, half a second after the last key. */
export function useEditSaver(tabId: number): (edit: Edit) => void {
  const waiting = useRef<ReadonlyMap<string, Waiting>>(new Map());

  // What was typed last must not be lost with the screen.
  useEffect(
    () => () => {
      for (const { timer, send } of waiting.current.values()) {
        clearTimeout(timer);
        send();
      }
    },
    [],
  );

  return useCallback(
    ({ setId, draftId, text }) => {
      const others = [...waiting.current].filter(([key]) => key !== draftId);
      clearTimeout(waiting.current.get(draftId)?.timer);
      waiting.current = new Map(others);
      // The store keeps no empty draft: the last version with words in it stays.
      if (text.trim() === "") return;
      const send = () => {
        waiting.current = new Map([...waiting.current].filter(([key]) => key !== draftId));
        // If it fails, the text is still on the screen and can be copied.
        void ask("workspace.save-edit", { tabId, setId, draftId, text });
      };
      waiting.current = new Map([
        ...others,
        [draftId, { timer: setTimeout(send, SAVE_AFTER_MS), send }],
      ]);
    },
    [tabId],
  );
}
