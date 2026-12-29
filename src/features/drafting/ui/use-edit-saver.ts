import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@/shared/messaging/client";

/** R-033 */
const SAVE_AFTER_MS = 500;

/** The worker knows the tab of a page from Chrome, so a page does not name it. */
export const ofTab = (tabId: number | null) => (tabId === null ? {} : { tabId });

type Edit = Readonly<{ setId: string; draftId: string; text: string }>;
type Waiting = Readonly<{ timer: ReturnType<typeof setTimeout>; send: () => void }>;
type Saver = Readonly<{
  saveEdit: (edit: Edit) => void;
  /** Sends what waits, without the delay. */
  saveNow: () => void;
  /** The drafts whose last change could not be stored. */
  unsaved: ReadonlySet<string>;
}>;

const without = <T>(items: Iterable<readonly [string, T]>, draftId: string) =>
  [...items].filter(([key]) => key !== draftId);

/**
 * The page is losing the user, first to last. The earlier a message is sent, the likelier it arrives:
 * at `pagehide` alone it is lost in Chrome's side panel.
 */
const LEAVING = ["blur", "beforeunload", "visibilitychange", "pagehide"] as const;

/**
 * Stores what the user typed in a draft, half a second after the last key, or at once when the user
 * leaves the panel. No promise: Chrome 116 drops most messages of a page that closes at that moment,
 * so there up to half a second of typing can be lost if the panel closes while it has the focus.
 *
 * In LinkedIn's page (`tabId` is null) Luddy adds no listeners to the window. The card says when.
 */
export function useEditSaver(tabId: number | null): Saver {
  const waiting = useRef<ReadonlyMap<string, Waiting>>(new Map());
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(new Set());

  const saveNow = useCallback(() => {
    for (const { timer, send } of waiting.current.values()) {
      clearTimeout(timer);
      send();
    }
  }, []);
  useEffect(() => {
    if (tabId === null) return saveNow;
    // Closing the panel ends the page, and then React removes nothing. The capture phase of the
    // window also sees `visibilitychange`, which belongs to the document.
    for (const event of LEAVING) window.addEventListener(event, saveNow, true);
    return () => {
      for (const event of LEAVING) window.removeEventListener(event, saveNow, true);
      saveNow();
    };
  }, [tabId, saveNow]);

  const saveEdit = useCallback(
    ({ setId, draftId, text }: Edit) => {
      const others = without(waiting.current, draftId);
      clearTimeout(waiting.current.get(draftId)?.timer);
      waiting.current = new Map(others);
      // The store keeps no empty draft: the last version with words in it stays.
      if (text.trim() === "") return;
      const send = () => {
        waiting.current = new Map(without(waiting.current, draftId));
        void ask("workspace.save-edit", { ...ofTab(tabId), setId, draftId, text }).then(({ ok }) =>
          setUnsaved((before) => {
            if (before.has(draftId) !== ok) return before;
            return new Set(
              ok ? [...before].filter((one) => one !== draftId) : [...before, draftId],
            );
          }),
        );
      };
      waiting.current = new Map([
        ...others,
        [draftId, { timer: setTimeout(send, SAVE_AFTER_MS), send }],
      ]);
    },
    [tabId],
  );
  return { saveEdit, saveNow, unsaved };
}
