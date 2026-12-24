/** Cleaning of model text and page text in research (SR-11, AC-012c). */
import { withoutHidden } from "@/features/drafting/domain/text";
import { findAddresses } from "@/features/drafting/domain/web-addresses";

const MARKDOWN_LINK = /\[([^[\]\n]{1,200})\]\(([^()\s]{1,2000})\)/g;

/** What an address leaves behind: empty brackets, two spaces, a space before a full stop. */
const tidied = (text: string) =>
  text
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/ {2,}/g, " ")
    .replace(/ ([.,;:!?)])/g, "$1");

/**
 * Model text as the user may see it. An address is taken out, because only the search may bring one.
 * `allowed`: the ones that stand in the user's own text or name a shown source.
 */
export function cleanText(text: string, allowed: readonly string[] = []): string {
  const plain = withoutHidden(text).replace(MARKDOWN_LINK, "$1 $2");
  const known = new Set(allowed);
  const foreign = findAddresses(plain).filter(
    ({ start, end }) => !known.has(plain.slice(start, end)),
  );
  if (foreign.length === 0) return plain.trim();
  let shown = "";
  let place = 0;
  for (const { start, end } of foreign) {
    shown += plain.slice(place, start);
    place = end;
  }
  return tidied(shown + plain.slice(place)).trim();
}

/** Text for one line, such as a title or a query. */
export const cleanLine = (text: string): string => withoutHidden(text).replace(/\s+/g, " ").trim();
