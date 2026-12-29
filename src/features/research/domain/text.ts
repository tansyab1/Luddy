/** Cleaning of model text and page text in research (SR-11, AC-012c). */
import { withoutHidden } from "@/features/drafting/domain/text";
import { findAddresses } from "@/features/drafting/domain/web-addresses";

const MARKDOWN_LINK = /\[([^[\]\n]{1,200})\]\(([^()\s]{1,2000})\)/g;

/** Stands where an address was. Without it the words on both sides could make a new address. */
const TAKEN_OUT = " ";

/**
 * What an address leaves behind: empty brackets, two spaces, a space before a full stop. Only marks at
 * the end of a word move to the word before them: "evil .com" must not become an address.
 */
const tidied = (text: string) =>
  text
    .replace(/\(\s*\)|\[\s*\]/g, TAKEN_OUT)
    .replace(/ {2,}/g, " ")
    .replace(/(?<![:/\\]) (?=[.,;:!?)][.,;:!?)\]"'”’»]*(?:\s|$))/g, "");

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
    shown += plain.slice(place, start) + TAKEN_OUT;
    place = end;
  }
  return tidied(shown + plain.slice(place)).trim();
}

/** Also with an ending that no address has: "@" between two names is enough. */
const MAIL_ADDRESS = /[^\s@]{1,64}@[^\s@]{1,255}/g;
const HOST_ALONE = /^[^\s/@:?#\\]+$/;
/** The dots of a name in every form: "a.com", "a。com", "a[.]com". */
const NOT_IN_WORD = /[^\p{L}\p{N}\p{M}\p{Extended_Pictographic}_-]+/gu;
/** A dot, also in brackets, that would make a name of the last word and what follows. */
const DOT_NEXT = /^[.。[({]/;

/**
 * What may go to a search: no mail address and no web address, also not one of the post. They can
 * name a person or hold a token. A name such as "Booking.com" stays as words, without its dot.
 */
export function cleanQuery(text: string): string {
  const plain = withoutHidden(text).replace(MAIL_ADDRESS, TAKEN_OUT);
  let shown = "";
  let place = 0;
  for (const { start, end } of findAddresses(plain)) {
    const address = plain.slice(start, end);
    const words = HOST_ALONE.test(address) ? address.replace(NOT_IN_WORD, " ") : TAKEN_OUT;
    const space = DOT_NEXT.test(plain.charAt(end)) ? TAKEN_OUT : "";
    shown += plain.slice(place, start) + words + space;
    place = end;
  }
  return cleanLine(tidied(shown + plain.slice(place)));
}

/** Text for one line, such as a title or a query. */
export const cleanLine = (text: string): string => withoutHidden(text).replace(/\s+/g, " ").trim();
