/**
 * Changing a draft that has source links (SR-10, SR-29). A page chooses the words of its own address,
 * so an address can carry an instruction. The model gets the words only, and code puts every address
 * back as the user left it: one that was removed stays away, one that was changed stays changed.
 */
import { DRAFT_MAX_CHARS } from "@/shared/config/limits";
import { withoutHidden } from "./text";
import { findAddresses } from "./web-addresses";

/** Fewer characters are no answer that is worth a request. */
const ROOM_MIN_CHARS = 100;
/** An address goes on to here. `findAddresses` may stop earlier, for example at a bracket. */
const REST = /[^\s"<>[\]\u0080-\uffff]*/y;
const LAST_MARKS = /[.,;:!?)]+$/;
/** What stands in the text for an address between the words. The user may have such a gap too. */
const MARK = /\[link (\d{1,6})\]/gi;
const MARK_WITH_SPACE = /(\s*)\[link (\d{1,6})\]/gi;
const markOf = (number: number) => `[link ${number}]`;

type Address = Readonly<{ start: number; end: number }>;

function wholeAddresses(text: string, added: readonly string[]): readonly Address[] {
  return findAddresses(text).reduce<readonly Address[]>((found, { start, end }) => {
    // The rest of an address that is already in.
    if (start < (found.at(-1)?.end ?? 0)) return found;
    REST.lastIndex = start;
    const rest = REST.exec(text)?.[0] ?? "";
    const known = added.filter((one) => rest.startsWith(one)).map((one) => one.length);
    const length = Math.max(end - start, rest.replace(LAST_MARKS, "").length, ...known);
    return [...found, { start, end: start + length }];
  }, []);
}

/** Where the lines at the end begin that hold nothing but addresses. */
function blockStart(text: string, addresses: readonly Address[]): number {
  return addresses.reduceRight((begin, { start, end }) => {
    const isLastLine = text.slice(end, begin).trim() === "";
    return isLastLine && /(?:^|\n)[ \t]*$/.test(text.slice(0, start)) ? start : begin;
  }, text.length);
}

type Withheld = Readonly<{
  /** The text for the model. Empty: the draft has nothing but links. */
  words: string;
  /** How long the answer may be. */
  maxChars: number;
  /** False: the links leave too little room for words. */
  hasRoom: boolean;
  /** The answer with every address in its place, each one once. */
  restore: (answer: string) => string;
}>;

/** `added`: the links that code wrote below the draft. */
export function withholdLinks(draft: string, added: readonly string[]): Withheld {
  const text = withoutHidden(draft).trimEnd();
  const addresses = wholeAddresses(text, added);
  const begin = blockStart(text, addresses);
  const inside = addresses.filter(({ start }) => start < begin);
  const own = text.slice(0, begin).trimEnd();
  const block = text.slice(own.length);

  const first = 1 + Math.max(0, ...[...text.matchAll(MARK)].map(([, number]) => Number(number)));
  const links = new Map(
    inside.map(({ start, end }, index) => [first + index, text.slice(start, end)]),
  );
  const between = inside.map(({ end }, index) => own.slice(end, inside[index + 1]?.start));
  const words =
    own.slice(0, inside[0]?.start) +
    between.map((after, index) => markOf(first + index) + after).join("");

  const restore = (answer: string) => {
    const seen = new Set<number>();
    const placed = answer.replace(MARK_WITH_SPACE, (all, space: string, digits: string) => {
      const link = links.get(Number(digits));
      if (link === undefined) return all;
      if (seen.has(Number(digits))) return "";
      seen.add(Number(digits));
      return space + link;
    });
    const dropped = [...links].filter(([number]) => !seen.has(number)).map(([, link]) => link);
    if (dropped.length === 0) return placed + block;
    return [`${placed}\n`, ...dropped, block.trimStart()].join("\n").trimEnd();
  };

  // Each one inside may have to go below, with its line breaks.
  const taken = [...links.values()].reduce((sum, link) => sum + link.length + 2, block.length);
  const maxChars = DRAFT_MAX_CHARS - taken;
  return { words: words.trim(), maxChars, hasRoom: maxChars >= ROOM_MIN_CHARS, restore };
}
