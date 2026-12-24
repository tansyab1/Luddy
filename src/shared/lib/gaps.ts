/** The gaps that the user must fill in before a draft is used (RS-19). */

/** Counted in characters as people see them in a list of code points, not in UTF-16 units. */
const GAP = /\[(?=[^[\]]*[^\s[\]])[^[\]]{2,80}\]/gu;

export type Gap = Readonly<{ start: number; end: number }>;

/** Where the text still needs the user, as positions for a selection in its field. */
export const findGaps = (text: string): readonly Gap[] =>
  Array.from(text.matchAll(GAP), ({ index, 0: gap }) => ({
    start: index,
    end: index + gap.length,
  }));
