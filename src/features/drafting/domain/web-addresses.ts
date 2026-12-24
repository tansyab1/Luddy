/**
 * Finds web and mail addresses in a text, also when they are written to be missed (AC-005d). Where
 * it is not sure, it takes a name for an address: a needless gap costs the user a moment, and a link
 * from an injected instruction can cost more.
 *
 * Left alone on purpose, because no program makes a link of them:
 * - addresses in words or with spaces ("evil dot com", "evil . com"), and encoded dots ("&#46;");
 * - phone numbers, and names without an ending ("localhost") if no scheme stands before them;
 * - a dot and a short word with a capital, which is a sentence without its space: "sold it.In 2020";
 * - after an ideographic full stop: an ending in Chinese letters, a capitalised word after Chinese
 *   text, and the short names in `CAPITAL_WORDS`, because a new sentence begins there.
 */
import { TOP_LEVEL_DOMAINS } from "./top-level-domains";

export type Place = Readonly<{ start: number; end: number }>;

// Letters
/** Scripts that write words without spaces, so that an address can begin in the middle of them. */
const JOINED =
  "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Thai}\\p{sc=Lao}\\p{sc=Khmer}\\p{sc=Myanmar}";
/** Everything else that browsers accept in a name, with the marks and joiners that can stay in it. */
const SPACED = `[[\\p{L}\\p{N}\\p{M}\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\p{RI}_\\-\\u200c\\u200d]--[${JOINED}]]`;
/** Starts only where a word starts, so that a long text is read once. */
const FIRST_LABEL = `(?:(?<!${SPACED})${SPACED}+|(?<![${JOINED}])[${JOINED}]+)`;
const LABEL = `(?:${SPACED}+|[${JOINED}]+)`;
const DOT = "(?:[.。]|\\[\\.\\]|\\(\\.\\)|\\{\\.\\}|\\[dot\\]|\\(dot\\))";
const NAME = new RegExp(`${FIRST_LABEL}(?:${DOT}${LABEL})+`, "giv");
const NAME_PART = new RegExp(`(${DOT})?(${LABEL})`, "giv");

// What stands around a name
const NOT_IN_ADDRESS = "\\s<>\"'“”‘’«»\\[\\]\\(\\)（）。，、；！？」』】";
const PORT_AND_PATH = /^(?::\d{1,5}(?!\d))?(?:[/?#\\][^\s<>"'()[\]\u0080-\uffff]*)?/;
const BEFORE_NAME = /(?:(?:mailto|https?|ftp):)?[/\\]*(?:[\p{L}\p{N}._+%'-]{1,64}@)?$/iu;
const LONGEST_BEFORE = 80;

const WITH_SCHEME = new RegExp(
  [
    `[a-z][a-z\\d+.\\-]{1,20}:(?://|\\\\\\\\)[/\\\\]*(?:\\[[\\da-f:.]+\\][^${NOT_IN_ADDRESS}]*|[^${NOT_IN_ADDRESS}]+)`,
    `(?<![a-z\\d])(?:https?|ftp):[/\\\\][^/\\\\${NOT_IN_ADDRESS}][^${NOT_IN_ADDRESS}]*`,
    `(?<![a-z\\d])(?:mailto|javascript|vbscript):[^${NOT_IN_ADDRESS}]+`,
    `(?<![a-z\\d])data:[a-z]+/[a-z\\d.+\\-]+[;,][^${NOT_IN_ADDRESS}]*`,
  ].join("|"),
  "giu",
);
/** Ends the sentence and not the address. */
const LAST_MARKS = /[.,;:!?)\]]+$/;

// Names that look like addresses
/** Without a path or a port, and only in exactly this form. */
const TECHNICAL_NAMES: ReadonlySet<string> = new Set([
  "ASP.NET",
  "ADO.NET",
  "ML.NET",
  "VB.NET",
  "Socket.IO",
]);
/** Endings that no address has: "Node.js/React". */
const FILE_ENDINGS: ReadonlySet<string> = new Set(["js", "ts", "jsx", "tsx"]);
const SENTENCE_WORDS: ReadonlySet<string> = new Set(
  "Am As At Be By Do In Is It Me My No So To Us".split(" "),
);
const CAPITAL_WORDS: ReadonlySet<string> = new Set(["AI", "IT", "PR", "TV"]);

/**
 * Turns every letter that has a plain form into it, as browsers do: "ｃｏｍ" and "𝐜𝐨𝐦" are "com".
 * `placeOf` gives the place in the original text.
 */
function plainForm(text: string): Readonly<{ plain: string; placeOf: (index: number) => number }> {
  let plain = "";
  const places: number[] = [];
  let place = 0;
  for (const letter of text) {
    const form = letter.normalize("NFKC");
    const used = form.length === 1 ? form : letter;
    for (let index = 0; index < used.length; index += 1) places.push(place + index);
    plain += used;
    place += letter.length;
  }
  return { plain, placeOf: (index) => places[index] ?? text.length };
}

type Part = Readonly<{ dot: string; label: string; end: number }>;

const partsOf = (name: string): readonly Part[] =>
  Array.from(name.matchAll(NAME_PART), ({ index, 0: all, 1: dot = "", 2: label = "" }) => ({
    dot,
    label,
    end: index + all.length,
  }));

const isAscii = (text: string) => /^[\x21-\x7e]*$/.test(text);
const isJoined = (text: string) => new RegExp(`^[${JOINED}]`, "v").test(text);

/** The ending at the start of `label`, or null. Joined scripts go on without a space after it. */
function endingIn(label: string): string | null {
  const word = label
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\ufe0f\u200c\u200d]/g, "");
  if (!isJoined(label)) return TOP_LEVEL_DOMAINS.has(word) ? label : null;
  for (let length = label.length; length > 0; length -= 1) {
    if (TOP_LEVEL_DOMAINS.has(label.slice(0, length))) return label.slice(0, length);
  }
  return null;
}

/** Whether a new sentence begins at `part`, whose space is missing or not needed. */
function startsSentence(part: Part, before: Part | undefined): boolean {
  const { dot, label } = part;
  if (dot !== "。") return SENTENCE_WORDS.has(label);
  if (!isAscii(label) || CAPITAL_WORDS.has(label)) return true;
  return isJoined(before?.label ?? "") && /^[A-Z]/.test(label);
}

const isIpAddress = (parts: readonly Part[]) =>
  parts.length === 4 && parts.every(({ label }) => /^\d{1,3}$/.test(label) && Number(label) < 256);

/** Where the address in `name` ends, counted from its start. Null: it is none. */
function endOfHost(name: string, rest: string): number | null {
  const parts = partsOf(name);
  const last = parts.at(-1);
  const hasPath = /^(?::\d+)?[/\\?#][^\s.,;:!?)\]]/.test(rest);
  const isWhole =
    isIpAddress(parts) ||
    parts[0]?.label.toLowerCase() === "www" ||
    (hasPath && /^\p{L}{2,24}$/u.test(last?.label ?? "") && !FILE_ENDINGS.has(last?.label ?? ""));
  if (isWhole) return name.length;
  const found = parts.findLastIndex(
    (part, index) =>
      index > 0 && endingIn(part.label) !== null && !startsSentence(part, parts[index - 1]),
  );
  const part = parts[found];
  if (!part) return null;
  return part.end - part.label.length + (endingIn(part.label) ?? "").length;
}

function placesOfNames(text: string): readonly Place[] {
  return Array.from(text.matchAll(NAME)).flatMap(({ index, 0: name }) => {
    const hostEnd = endOfHost(name, text.slice(index + name.length, index + name.length + 10));
    if (hostEnd === null) return [];
    const end = index + hostEnd;
    // What follows a shorter host is the next sentence, not its path.
    const [more = ""] = hostEnd === name.length ? (PORT_AND_PATH.exec(text.slice(end)) ?? []) : [];
    const [before = ""] =
      BEFORE_NAME.exec(text.slice(Math.max(0, index - LONGEST_BEFORE), index)) ?? [];
    if (before === "" && more.replace(LAST_MARKS, "") === "" && TECHNICAL_NAMES.has(name))
      return [];
    return [{ start: index - before.length, end: end + more.length }];
  });
}

/** Without overlaps, in the order of the text. */
function joined(places: readonly Place[]): readonly Place[] {
  return places
    .toSorted((one, other) => one.start - other.start)
    .reduce<readonly Place[]>((done, place) => {
      const last = done.at(-1);
      if (!last || place.start >= last.end) return [...done, place];
      return [...done.slice(0, -1), { start: last.start, end: Math.max(last.end, place.end) }];
    }, []);
}

export function findAddresses(text: string): readonly Place[] {
  const { plain, placeOf } = plainForm(text);
  const withScheme = Array.from(plain.matchAll(WITH_SCHEME), ({ index, 0: found }) => ({
    start: index,
    end: index + found.length,
  }));
  return joined([...withScheme, ...placesOfNames(plain)]).map(({ start, end }) => {
    const [marks = ""] = LAST_MARKS.exec(plain.slice(start, end)) ?? [];
    return { start: placeOf(start), end: placeOf(end - marks.length) };
  });
}
