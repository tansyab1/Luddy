/** Cleaning of model text (SR-11), and the gaps that the user must fill in (RS-19). */
import { drafting } from "@/shared/i18n/en/drafting";
import { findAddresses } from "./web-addresses";

const LINE_BREAK = /\r\n?|\u2028|\u2029/g;
/**
 * Joiners and emoji variants that belong to the writing: between two emoji, after an emoji, and
 * between letters of scripts that use them. Everywhere else they could hide a message.
 */
const NEEDED =
  /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d(?=\p{Extended_Pictographic})|(?<=[\p{Extended_Pictographic}#*\d])\ufe0f|(?<=[\p{Script=Arabic}\p{Script=Devanagari}])[\u200c\u200d](?=[\p{Script=Arabic}\p{Script=Devanagari}])/u;
/** Everything without a shape of its own, and characters that change the direction. */
const HIDDEN = /[\p{Default_Ignorable_Code_Point}\ufff9-\ufffb]|(?![\n\t])\p{Cc}/u;
const NEEDED_OR_HIDDEN = new RegExp(`(${NEEDED.source})|${HIDDEN.source}`, "gu");

/** Text that shows everything it holds. */
export const withoutHidden = (text: string): string =>
  text
    .replace(LINE_BREAK, "\n")
    .replace(NEEDED_OR_HIDDEN, (_hidden, needed: string | undefined) => needed ?? "");

// Web addresses
export const addressesIn = (text: string): readonly string[] =>
  findAddresses(text).map(({ start, end }) => text.slice(start, end));

const MARKDOWN_LINK = /\[([^[\]\n]{1,200})\]\(([^()\s]{1,2000})\)/g;

/**
 * A draft as the user may see it. An address that the user did not write becomes a gap (AC-005d).
 * `ownAddresses`: the ones that the user did write.
 */
export function cleanDraft(text: string, ownAddresses: readonly string[] = []): string {
  const gap = drafting.linkGap;
  const plain = withoutHidden(text)
    .replaceAll("［", "[")
    .replaceAll("］", "]")
    .replace(MARKDOWN_LINK, "$1 $2");
  let shown = "";
  let place = 0;
  for (const { start, end } of findAddresses(plain)) {
    const address = plain.slice(start, end);
    shown += plain.slice(place, start) + (ownAddresses.includes(address) ? address : gap);
    place = end;
  }
  return (shown + plain.slice(place)).replaceAll(`[${gap}]`, gap).trim();
}

// Gaps
/** Counted in characters as people see them in a list of code points, not in UTF-16 units. */
const GAP = /\[(?=[^[\]]*[^\s[\]])[^[\]]{2,80}\]/gu;

export type Gap = Readonly<{ start: number; end: number }>;

/** Where the text still needs the user, as positions for a selection in its field. */
export const findGaps = (text: string): readonly Gap[] =>
  Array.from(text.matchAll(GAP), ({ index, 0: gap }) => ({
    start: index,
    end: index + gap.length,
  }));
