/** Cleaning of model text (SR-11). */
import { drafting } from "@/shared/i18n/en/drafting";
import { visibleText } from "@/shared/lib/visible-text";
import { findAddresses } from "./web-addresses";

const LINE_BREAK = /\r\n?|\u2028|\u2029/g;
/** Text that shows everything it holds, with one kind of line break. */
export const withoutHidden = (text: string): string => visibleText(text.replace(LINE_BREAK, "\n"));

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
  const own = new Set(ownAddresses);
  let shown = "";
  let place = 0;
  for (const { start, end } of findAddresses(plain)) {
    const address = plain.slice(start, end);
    shown += plain.slice(place, start) + (own.has(address) ? address : gap);
    place = end;
  }
  return (shown + plain.slice(place)).replaceAll(`[${gap}]`, gap).trim();
}
