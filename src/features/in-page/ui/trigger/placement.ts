import type { Box, Room } from "../../domain/page-adapter";

/** `component.trigger.height`, which is also the width of the compact form. */
const SIZE_PX = 28;
const MARGIN_PX = 4;
/** Below this much free space only the mark is shown (ux-spec IP1). */
const FULL_FROM_PX = 96;
const COMPACT_FROM_PX = SIZE_PX + 2 * MARGIN_PX;
/** Heights that are tried in one row. */
const TOPS_MAX_COUNT = 40;

export type Slot = Readonly<{
  form: "full" | "compact";
  left: number;
  right: number;
  top: number;
  /** The trigger stands at the end of the line, which is on the left in a right-to-left text. */
  isAtLeft: boolean;
}>;
type Gap = Readonly<{ left: number; right: number }>;

/** In line with the row, or with something in it, or right above or below that. */
function topsIn(row: Box, taken: readonly Box[]): readonly number[] {
  const centred = ({ top, bottom }: Box) => (top + bottom - SIZE_PX) / 2;
  const tops = [
    centred(row),
    ...taken.map(centred),
    ...taken.flatMap(({ top, bottom }) => [bottom, top - SIZE_PX]),
  ];
  const fitting = tops.filter((top) => top >= row.top && top + SIZE_PX <= row.bottom);
  return [...new Set(fitting)].slice(0, TOPS_MAX_COUNT);
}

/** The free parts of a line, from left to right. */
function gapsAt(top: number, row: Box, taken: readonly Box[]): readonly Gap[] {
  const inTheWay = taken
    .filter((one) => one.top < top + SIZE_PX && one.bottom > top)
    .sort((one, other) => one.left - other.left);
  const gaps: Gap[] = [];
  let free = row.left;
  for (const { left, right } of inTheWay) {
    if (left > free) gaps.push({ left: free, right: Math.min(left, row.right) });
    free = Math.max(free, right);
  }
  return free < row.right ? [...gaps, { left: free, right: row.right }] : gaps;
}

/** Null if nothing is free: then there is no trigger, and the page stays as it is (AC-001c). */
export function findSlot({ rows, taken, isRightToLeft }: Room): Slot | null {
  for (const row of rows) {
    const near = taken.filter((one) => one.top < row.bottom && one.bottom > row.top);
    const lines = topsIn(row, near).map((top) => ({ top, gaps: gapsAt(top, row, near) }));
    for (const [form, minWidth] of [
      ["full", FULL_FROM_PX],
      ["compact", COMPACT_FROM_PX],
    ] as const) {
      for (const { top, gaps } of lines) {
        const wide = gaps.filter(({ left, right }) => right - left >= minWidth);
        const gap = isRightToLeft ? wide[0] : wide.at(-1);
        if (!gap) continue;
        const [left, right] = [gap.left + MARGIN_PX, gap.right - MARGIN_PX];
        return { form, left, right, top, isAtLeft: isRightToLeft };
      }
    }
  }
  return null;
}
