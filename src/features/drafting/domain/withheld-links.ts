/**
 * Changing a draft (SR-10, SR-11, SR-29). A page chooses the words of its own address, so an address
 * can carry an instruction, and what a model writes against an address of the user can make it lead to
 * another server. The model gets the words only, and code puts every address
 * back as the user left it: one that was removed stays away, one that was changed stays changed.
 */
import { DRAFT_MAX_CHARS } from "@/shared/config/limits";
import { withoutHidden } from "./text";
import { findAddresses } from "./web-addresses";

/** Fewer characters are no answer that is worth a request. */
const ROOM_MIN_CHARS = 100;
/** An address goes on to here. `findAddresses` may stop earlier, for example at a bracket. */
const REST = /[^\s"<>[\]\u0080-\uffff]*/y;
const LAST_MARKS = ".,;:!?";
/** What stands in the text for an address between the words. The user may have such a gap too. */
const MARK = /\[link (\d{1,6})\]/gi;
const markOf = (number: number) => `[link ${number}]`;
/** Some models write a mark as a Markdown link. */
const MARK_WITH_TARGET = /(\[link \d{1,6}\])\((?:\[link \d{1,6}\]|[^()\s]*)\)/gi;

/**
 * Text that touches a link becomes a part of it when a browser or a site reads it. So only the marks
 * of a sentence may touch one, and only if a space follows them. All others get a space, also the full
 * stops of other scripts, which browsers read as a dot.
 */
const TOUCHING_BEFORE = /([^\s"'“‘«([<])(["'“‘«([<]*)$/;
const TOUCHING_AFTER = /^([.,;:!?)\]>"”’»]*)([^\s.,;:!?)\]>"”’»])/;

type Address = Readonly<{ start: number; end: number }>;

const countOf = (sign: string, text: string) => text.split(sign).length - 1;

/** `rest` without what ends the sentence. A ")" is a part of the address if its "(" is one too. */
function withoutLastMarks(rest: string): string {
  let end = rest.length;
  let surplus = countOf(")", rest) - countOf("(", rest);
  for (; end > 0; end -= 1) {
    const last = rest.charAt(end - 1);
    if (last === ")" && surplus > 0) surplus -= 1;
    else if (!LAST_MARKS.includes(last)) break;
  }
  return rest.slice(0, end);
}

/** `rest` up to the ")" of a bracket that the sentence has opened before the address. */
function beforeOuterBracket(rest: string): string {
  let open = 0;
  for (let index = 0; index < rest.length; index += 1) {
    if (rest[index] === "(") open += 1;
    if (rest[index] === ")") open -= 1;
    if (open < 0) return rest.slice(0, index);
  }
  return rest;
}

function wholeAddresses(text: string, added: readonly string[]): readonly Address[] {
  return findAddresses(text).reduce<readonly Address[]>((found, { start, end }) => {
    const last = found.at(-1);
    // The rest of an address that is already in, or one that begins in it and goes on behind it.
    if (last && start < last.end) {
      return end <= last.end ? found : [...found.slice(0, -1), { start: last.start, end }];
    }
    REST.lastIndex = start;
    const rest = REST.exec(text)?.[0] ?? "";
    const line = text.slice(text.lastIndexOf("\n", start) + 1, start);
    const isInBrackets = countOf("(", line) > countOf(")", line);
    const own = withoutLastMarks(isInBrackets ? beforeOuterBracket(rest) : rest);
    const known = added.filter((one) => rest.startsWith(one)).map((one) => one.length);
    const length = Math.max(end - start, own.length, ...known);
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

/** All addresses of a text, to compare it with another one. */
const linksIn = (text: string, added: readonly string[]) =>
  wholeAddresses(text, added)
    .map(({ start, end }) => text.slice(start, end))
    .toSorted()
    .join("\n");

type Kept = Readonly<{
  links: ReadonlyMap<number, string>;
  block: string;
  /** False: every link goes below, where nothing touches it. */
  isInPlace: boolean;
}>;

/** The answer with each link once: for the first of its marks, or below if there is none. */
function putBack(answer: string, { links, block, isInPlace }: Kept): string {
  const marks = new RegExp(`\\[link 0*(${[...links.keys()].join("|")})\\]`, "gi");
  const [first = "", ...rest] = answer.split(marks);
  const left = new Map(links);
  let text = first;
  // `rest` has the number of a mark and the text after it, in turn.
  for (let index = 0; index < rest.length; index += 2) {
    const number = Number(rest[index]);
    const link = isInPlace ? left.get(number) : undefined;
    if (link === undefined) text = text.trimEnd();
    else text = text.replace(TOUCHING_BEFORE, "$1 $2") + link;
    if (link !== undefined) left.delete(number);
    text += (rest[index + 1] ?? "").replace(TOUCHING_AFTER, "$1 $2");
  }
  if (left.size === 0) return text + block;
  return [`${text}\n`, ...left.values(), block.trimStart()].join("\n").trim();
}

type Withheld = Readonly<{
  /** The text for the model. Empty: the draft has nothing but links. */
  words: string;
  /** How long the answer may be. */
  maxChars: number;
  /** False: the links leave too little room for words. */
  hasRoom: boolean;
  /** The answer with every address in its place or below, each one once and unchanged. */
  restore: (answer: string) => string;
}>;

/** Without the target. A bracket of the user behind a link gets a space, so it is none. */
export const withoutTargets = (answer: string, editedText: string): string =>
  answer.replace(MARK_WITH_TARGET, (all, mark: string) =>
    editedText.includes(all) ? `${mark} ${all.slice(mark.length)}` : mark,
  );

/** `added`: the links that code wrote below the draft. */
export function withholdLinks(draft: string, added: readonly string[]): Withheld {
  const text = withoutHidden(draft).trimEnd();
  const addresses = wholeAddresses(text, added);
  const begin = blockStart(text, addresses);
  const inside = addresses.filter(({ start }) => start < begin);
  const own = text.slice(0, begin).trimEnd();
  const block = text.slice(own.length);

  const gaps = new Set(Array.from(text.matchAll(MARK), ([, number]) => Number(number)));
  const free = Array.from({ length: inside.length + gaps.size }, (_, index) => index + 1).filter(
    (number) => !gaps.has(number),
  );
  const numbered = inside.map((address, index) => ({ ...address, number: free[index] ?? 0 }));
  const links = new Map(
    numbered.map(({ number, start, end }) => [number, text.slice(start, end)] as const),
  );
  const between = numbered.map(
    ({ number, end }, index) => markOf(number) + own.slice(end, inside[index + 1]?.start),
  );
  const words = own.slice(0, inside[0]?.start) + between.join("");

  const restore = (answer: string) => {
    if (links.size === 0) return answer + block;
    const inPlace = putBack(answer, { links, block, isInPlace: true });
    const isIntact = linksIn(inPlace, added) === linksIn(text, added);
    return isIntact ? inPlace : putBack(answer, { links, block, isInPlace: false });
  };

  // Each one inside may have to go below, with its line breaks.
  const taken = [...links.values()].reduce((sum, link) => sum + link.length + 2, block.length);
  const maxChars = DRAFT_MAX_CHARS - taken;
  return { words: words.trim(), maxChars, hasRoom: maxChars >= ROOM_MIN_CHARS, restore };
}
