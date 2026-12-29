import { MARK_GLYPH, MARK_RADIUS, MARK_SIZE, MARK_VIEW_BOX } from "./luddy-mark-shape";

/** Always beside the word "Luddy" (design-system §6). */
export const LuddyMark = () => (
  <svg viewBox={MARK_VIEW_BOX} aria-hidden="true" className="size-6 shrink-0">
    <rect width={MARK_SIZE} height={MARK_SIZE} rx={MARK_RADIUS} className="fill-primary" />
    <path d={MARK_GLYPH} className="fill-primary-foreground" />
  </svg>
);
