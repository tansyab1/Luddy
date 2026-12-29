import { createRoot } from "react-dom/client";
import { onTokens, sheetOf } from "../isolated";
import { Card } from "./card";
import css from "./card.css?inline";
import type { MountCard } from "./card-page";

let styles: CSSStyleSheet | undefined;

/** Fills the frame that the trigger script has drawn. */
export const mountCard: MountCard = (container, page) => {
  const holder = container.getRootNode();
  styles ??= sheetOf(onTokens(css));
  if (holder instanceof ShadowRoot) {
    holder.adoptedStyleSheets = [...holder.adoptedStyleSheets, styles];
  }
  const root = createRoot(container);
  let visit = 1;
  const show = (isOpen: boolean) => root.render(<Card {...{ page, visit, isOpen }} />);
  show(true);
  return {
    open: () => {
      visit += 1;
      show(true);
    },
    flush: () => show(false),
    unmount: () => root.unmount(),
  };
};
