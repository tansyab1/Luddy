/**
 * Between the trigger script, which knows the page, and the card script, which draws the content.
 * Both run in the same world of the extension, so the card script leaves a function there.
 */
import type { ComposerState, InsertMode, InsertResult, Reading } from "../../domain/page-adapter";

/** All that a card can do to the page. It belongs to one target, and looks again at each call. */
export type CardPage = Readonly<{
  kind: "post" | "reply";
  /** Null if the post or comment is gone. */
  read: () => Reading | null;
  /** What the user has selected in this post. Empty if nothing is. */
  readSelection: () => string;
  composerState: () => ComposerState["state"];
  insert: (text: string, mode: InsertMode) => Promise<InsertResult>;
  /** Folds the card, and gives the focus back to the trigger. */
  close: () => void;
  /** Gives the focus to the title of the card. */
  focusTitle: () => void;
  /** A card with drafts or with a running request must not be thrown away when it folds. */
  report: (work: Readonly<{ hasDrafts: boolean; isBusy: boolean }>) => void;
}>;

export type CardUi = Readonly<{
  /** The user has opened the card again. */
  open: () => void;
  /** Stores what the user has typed, now. */
  flush: () => void;
  unmount: () => void;
}>;
export type MountCard = (container: HTMLElement, page: CardPage) => CardUi;

declare global {
  /** The page can have an element with this ID, which then stands in its place until it is set. */
  var luddyCard: MountCard | undefined;
}

export const loadedCard = (): MountCard | null =>
  typeof globalThis.luddyCard === "function" ? globalThis.luddyCard : null;
