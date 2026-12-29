import { createContext, useContext } from "react";
import type { FocusPlan } from "@/shared/lib/use-focus-plan";

type DraftRow = Readonly<{ planRef: FocusPlan; focusOnDraft: () => void }>;

export const DraftRowContext = createContext<DraftRow | null>(null);

/** For a message that stands at an open draft: whether it takes the focus, and the way back. */
export function useDraftRow(): DraftRow {
  const row = useContext(DraftRowContext);
  if (!row) throw new Error("Only for what stands in an open draft.");
  return row;
}
