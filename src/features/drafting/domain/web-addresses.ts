/**
 * Finds web and mail addresses in a text, also when they are written to be missed (AC-005d). Where
 * it is not sure, it takes a name for an address: a needless gap costs the user a moment, and a link
 * from an injected instruction can cost more.
 *
 * Left alone on purpose, because no program makes a link of them:
 * - addresses in words or with spaces ("evil dot com", "evil . com"), and encoded dots ("&#46;");
 * - phone numbers, and names without an ending ("localhost") if no scheme stands before them;
 * - a dot and a short word with a capital, which is a sentence without its space: "sold it.In 2020";
 * - the same with a letter that only some languages have: "Finito.Già fatto";
 * - after an ideographic full stop: an ending in Chinese letters, a capitalised word after Chinese
 *   text, and the short names in `CAPITAL_WORDS`, because a new sentence begins there.
 */
import { TOP_LEVEL_DOMAINS } from "./top-level-domains";

export type Place = Readonly<{ start: number; end: number }>;

// Letters
/**
 * Scripts that write words without spaces, so that an address can begin in the middle of them. The last
 * range holds the forms of Han characters.
 */
const JOINED =
  "\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Thai}\\p{sc=Lao}\\p{sc=Khmer}\\p{sc=Myanmar}\\u{e0100}-\\u{e01ef}";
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
const PORT = /:\d{1,5}(?!\d)/y;
const PATH_START = /[/?#\\]/;
const PATH_END = /[\s<>"'()[\]\u0080-\uffff]/g;
/** Emoji and other signs between a host and its path. */
const SIGNS = /^[^\p{L}\p{N}.]*$/u;
const BEFORE_NAME = /(?:(?:mailto|https?|ftp):)?[/\\]*(?:[\p{L}\p{N}._+%'-]{1,64}@)?$/iu;
const LONGEST_BEFORE = 80;

const WITH_SCHEME = new RegExp(
  [
    `[a-z][a-z\\d+.\\-]{1,20}:(?://|\\\\\\\\)[/\\\\]*(?:\\[[\\da-f:.]+\\][^${NOT_IN_ADDRESS}]*|[^${NOT_IN_ADDRESS}]+)`,
    `(?<![a-z\\d])(?:https?|ftp):[/\\\\][^/\\\\${NOT_IN_ADDRESS}][^${NOT_IN_ADDRESS}]*`,
    `(?<![a-z\\d])(?:mailto|javascript|vbscript):[^${NOT_IN_ADDRESS}]+`,
    `(?<![a-z\\d])data:[a-z]+/[a-z\\d.+\\-]+[;,][^${NOT_IN_ADDRESS}]*`,
    // The URL parser of a browser takes any sign for a user name: "https://'@1249763844". It needs no
    // slash either. So whatever stands there is an address up to the next space, if it says anything.
    "(?:[a-z][a-z\\d+.\\-]{0,20}:(?://|\\\\\\\\)|https?:|(?<![a-z\\d])(?:ftp|wss?|mailto|javascript|vbscript):)(?=\\S*[\\p{L}\\p{N}\\p{Extended_Pictographic}])\\S+",
  ].join("|"),
  "giu",
);
/** End the sentence and not the address. */
const LAST_MARKS = ".,;:!?)]";
const ONLY_LAST_MARKS = /^[.,;:!?)\]]*$/;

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

const LONGEST_ENDING = Math.max(...Array.from(TOP_LEVEL_DOMAINS, ({ length }) => length));
/** Variants and joiners that can stand between the letters of an ending. */
const UNSEEN = /[\ufe0f\u200c\u200d]/g;
/** The digit of a keycap is a sign, and not a letter of the name before it. */
const GOES_ON_ASCII = /^(?!\d\ufe0f?\u20e3)[a-z\d]/i;
/** Scripts with endings of their own whose words are as long as their letters go on. */
const SCRIPTS = (
  "Cyrillic Greek Armenian Georgian Hebrew Arabic Devanagari Bengali Gurmukhi Gujarati " +
  "Oriya Tamil Telugu Kannada Malayalam Sinhala"
)
  .split(" ")
  .map((name) => new RegExp(`^\\p{sc=${name}}`, "u"));
/** Not for Korean: it adds particles to every name. */
const goesOnInScript = (ending: string, after: string) =>
  SCRIPTS.some((script) => script.test(ending) && script.test(after));
/** A word with a capital, such as "Già", in which an ending is only the first letters. */
const goesOnInLatin = (ending: string, after: string) =>
  /^[A-Z][a-z]+$/.test(ending) && /^(?![a-z])\p{sc=Latin}/iu.test(after);

/** Whether `after` stands behind a whole ending, and is not the rest of a longer word. */
function isEndingBefore(after: string, ending: string): boolean {
  if (after === "" || isJoined(ending)) return true;
  if (GOES_ON_ASCII.test(after) || goesOnInScript(ending, after)) return false;
  return !goesOnInLatin(ending, after);
}

/**
 * The longest ending at the start of `label`, or null. Anything can be glued to it: "com👍" and
 * "com에서" are the ending "com", and "company" has none.
 */
function endingIn(label: string): string | null {
  const longest = Math.min(label.length, LONGEST_ENDING + 1);
  for (let length = longest; length > 0; length -= 1) {
    const ending = label.slice(0, length);
    const word = ending.normalize("NFKC").toLowerCase().replace(UNSEEN, "");
    const isKnown = TOP_LEVEL_DOMAINS.has(word);
    if (isKnown && isEndingBefore(label.slice(length, length + 3), ending)) return ending;
  }
  return null;
}

/** Whether a new sentence begins with `ending`, whose space is missing or not needed. */
function startsSentence(ending: string, { dot, label }: Part, before: Part | undefined): boolean {
  if (dot !== "。") return SENTENCE_WORDS.has(ending);
  if (!isAscii(ending) || CAPITAL_WORDS.has(ending)) return true;
  return isJoined(before?.label ?? "") && /^[A-Z]/.test(label);
}

/** Where the last number of an IP address ends in `parts`, or null. Signs can be glued to it. */
function endOfIpAddress(parts: readonly Part[]): number | null {
  const numbers = parts.map(({ label }, index) =>
    index === 3 ? /^\d{1,3}(?=$|[_\-]+$|[^\0-\x7f])/.exec(label)?.[0] : label,
  );
  const isAddress =
    numbers.length === 4 && numbers.every((one = "") => /^\d{1,3}$/.test(one) && Number(one) < 256);
  const last = parts.at(-1);
  if (!isAddress || !last) return null;
  return last.end - last.label.length + (numbers.at(-1) ?? "").length;
}

/** Where the address in `name` ends, counted from its start. Null: it is none. */
function endOfHost(name: string, rest: string): number | null {
  const parts = partsOf(name);
  const last = parts.at(-1)?.label ?? "";
  const hasPath = /^(?::\d+)?[/\\?#][^\s.,;:!?)\]]/.test(rest);
  const isWhole =
    parts[0]?.label.toLowerCase() === "www" ||
    (hasPath && /^\p{L}{2,24}$/u.test(last) && !FILE_ENDINGS.has(last));
  if (isWhole) return name.length;
  const ofIpAddress = endOfIpAddress(parts);
  if (ofIpAddress !== null) return ofIpAddress;
  for (let index = parts.length - 1; index > 0; index -= 1) {
    const part = parts[index];
    const ending = part && endingIn(part.label);
    if (ending && !startsSentence(ending, part, parts[index - 1])) {
      return part.end - part.label.length + ending.length;
    }
  }
  return null;
}

/** Where a port and a path from `start` end. Asked in the order of the text, it reads it once. */
function pathReader(text: string) {
  let pathEnd = -1;
  return (start: number): number => {
    PORT.lastIndex = start;
    const afterPort = start + (PORT.exec(text)?.[0] ?? "").length;
    if (!PATH_START.test(text.charAt(afterPort))) return afterPort;
    if (pathEnd < afterPort) {
      PATH_END.lastIndex = afterPort;
      pathEnd = PATH_END.exec(text)?.index ?? text.length;
    }
    return pathEnd;
  };
}

function placesOfNames(text: string): readonly Place[] {
  const endOfPath = pathReader(text);
  return Array.from(text.matchAll(NAME)).flatMap(({ index, 0: name }) => {
    const nameEnd = index + name.length;
    const hostLength = endOfHost(name, text.slice(nameEnd, nameEnd + 10));
    if (hostLength === null) return [];
    const hostEnd = index + hostLength;
    const pathEnd = endOfPath(nameEnd);
    const hasPath = !ONLY_LAST_MARKS.test(text.slice(nameEnd, pathEnd));
    // Letters behind a shorter host are the next word, and what follows them is not its path.
    const isPathOfHost = hasPath && SIGNS.test(name.slice(hostLength));
    const [before = ""] =
      BEFORE_NAME.exec(text.slice(Math.max(0, index - LONGEST_BEFORE), index)) ?? [];
    const isTechnical = TECHNICAL_NAMES.has(name.slice(0, hostLength));
    if (isTechnical && before === "" && !isPathOfHost) return [];
    return [{ start: index - before.length, end: isPathOfHost ? pathEnd : hostEnd }];
  });
}

/** Without overlaps, in the order of the text. Two that touch are one. */
function joined(places: readonly Place[]): readonly Place[] {
  const done: Place[] = [];
  for (const place of places.toSorted((one, other) => one.start - other.start)) {
    const last = done.at(-1);
    if (!last || place.start > last.end) done.push(place);
    else done.splice(-1, 1, { start: last.start, end: Math.max(last.end, place.end) });
  }
  return done;
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i;
/** A host that ends with a path, a query or a fragment. What follows them cannot change it. */
const HAS_PATH = /^[/\\]*[^/\\?#]+[/\\?#]/;
const AFTER_HOST = /[@/\\?#\s]/g;
const SPACE = /\s/g;

/**
 * With an "@" further on in the same word, all before it is only a user name: "https://a.example'@1"
 * leads to "1". So such an address goes on to the next space. The places are in the order of the text,
 * and each part of it is read once.
 */
function withRealHost(text: string, places: readonly Place[]): readonly Place[] {
  let next = -1;
  return places.map((place) => {
    const address = text.slice(place.start, place.end).replace(SCHEME, "");
    if (HAS_PATH.test(address)) return place;
    if (next < place.end) {
      AFTER_HOST.lastIndex = place.end;
      next = AFTER_HOST.exec(text)?.index ?? text.length;
    }
    if (text.charAt(next) !== "@") return place;
    SPACE.lastIndex = next;
    return { start: place.start, end: SPACE.exec(text)?.index ?? text.length };
  });
}

function withoutLastMarks(text: string, { start, end }: Place): Place {
  let last = end;
  while (last > start && LAST_MARKS.includes(text.charAt(last - 1))) last -= 1;
  return { start, end: last };
}

/** `text` with spaces instead of `places`, so that every other letter keeps its place. */
function without(places: readonly Place[], text: string): string {
  let rest = "";
  let from = 0;
  for (const { start, end } of places) {
    rest += text.slice(from, start) + " ".repeat(end - start);
    from = end;
  }
  return rest + text.slice(from);
}

/** The whole words, from space to space, in which one of `places` begins. */
function wordsWith(places: readonly Place[], text: string): readonly Place[] {
  let next = 0;
  return Array.from(text.matchAll(/\S+/g)).flatMap(({ index: start, 0: word }) => {
    const end = start + word.length;
    const before = next;
    while ((places[next]?.start ?? Infinity) < end) next += 1;
    return next > before ? [{ start, end }] : [];
  });
}

function placesIn(text: string): readonly Place[] {
  const withScheme = Array.from(text.matchAll(WITH_SCHEME), ({ index, 0: found }) => ({
    start: index,
    end: index + found.length,
  }));
  const places = joined([...withScheme, ...placesOfNames(text)]);
  return joined(withRealHost(text, places)).map((place) => withoutLastMarks(text, place));
}

function placesInBothForms(text: string): readonly Place[] {
  const { plain, placeOf } = plainForm(text);
  const places = placesIn(plain).map(({ start, end }) => ({
    start: placeOf(start),
    end: placeOf(end),
  }));
  // Also as it is written: a plain form can hide an ending, as "com²" becomes "com2".
  return plain === text ? places : joined([...places, ...placesIn(text)]);
}

export function findAddresses(text: string): readonly Place[] {
  const found = placesInBothForms(text);
  // What is glued to a link can hide behind it: "a.comhttps:x@1" and "a.com:80javascript:x". It would
  // stand free when the link is taken out, so such a word goes as a whole.
  const left = placesInBothForms(without(found, text));
  return joined([...found, ...wordsWith(left, text)]).map((place) => withoutLastMarks(text, place));
}
