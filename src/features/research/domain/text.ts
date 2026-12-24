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

/** Also with an ending that no address has: "@" between two names is enough. */
const MAIL_ADDRESS = /[^\s@]{1,64}@[^\s@]{1,255}/g;
const HOST_ALONE = /^[^\s/@:?#\\]+$/;

/**
 * What may go to a search: no mail address and no web address, also not one of the post. They can
 * name a person or hold a token. A name such as "Booking.com" stays as words, without its dot.
 */
export function cleanQuery(text: string): string {
  const plain = withoutHidden(text).replace(MAIL_ADDRESS, "");
  let shown = "";
  let place = 0;
  for (const { start, end } of findAddresses(plain)) {
    const address = plain.slice(start, end);
    const words = HOST_ALONE.test(address) ? address.replaceAll(".", " ") : "";
    shown += plain.slice(place, start) + words;
    place = end;
  }
  return cleanLine(tidied(shown + plain.slice(place)));
}

/** Text for one line, such as a title or a query. */
export const cleanLine = (text: string): string => withoutHidden(text).replace(/\s+/g, " ").trim();
