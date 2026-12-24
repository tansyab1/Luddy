/**
 * The words that a person sees in an element, as plain text. Hidden parts are left out, and so is
 * everything that the page cuts off below a clamp (R-003). The amount of work is limited, whatever
 * the page puts there.
 */
import {
  attribute,
  boxOf,
  firstChild,
  heightsOf,
  matches,
  nextSibling,
  tagName,
  textLength,
  textStart,
} from "./dom";
import { NOT_TEXT } from "./signals";

const NODES_MAX_COUNT = 5_000;
const DEPTH_MAX = 200;
/** Spaces that fall away are read too, so more is read than kept, but not without an end. */
const READ_FACTOR = 2;
const EMOJI_MAX_CHARS = 16;
const ROUNDING_PX = 1;
const SPACES = /[ \t\n\r\f]+/g;
const EMOJI = /^\p{Extended_Pictographic}/u;
const BLOCK_DISPLAY = /^(?:block|flex|grid|list-item|table|flow-root|-webkit-box)/;

export type PlainText = Readonly<{
  text: string;
  /** The page or a limit has cut something off. */
  isCut: boolean;
}>;

/** Never ends in the middle of a character that takes two units. */
export function cutAt(text: string, max: number): string {
  if (text.length <= max) return text;
  const lastUnit = text.charCodeAt(max - 1);
  return text.slice(0, lastUnit >= 0xd800 && lastUnit < 0xdc00 ? max - 1 : max);
}

/** Joins words as a browser shows them: one space, no space at the ends of a line. */
function createLines() {
  const pieces: string[] = [];
  let isLineEmpty = true;
  let hasSpace = false;
  const addWords = (words: string) => {
    const collapsed = words.replace(SPACES, " ");
    const inner = collapsed.trim() === "" ? "" : collapsed.replace(/^ | $/g, "");
    if (collapsed.startsWith(" ")) hasSpace = true;
    if (!inner) return;
    pieces.push(hasSpace && !isLineEmpty ? " " : "", inner);
    isLineEmpty = false;
    hasSpace = collapsed.endsWith(" ");
  };
  const breakLine = () => {
    pieces.push("\n");
    isLineEmpty = true;
    hasSpace = false;
  };
  return {
    addWords,
    addPreformatted: (words: string) => {
      words.split("\n").forEach((line, index) => {
        if (index > 0) breakLine();
        addWords(line);
      });
    },
    breakLine,
    /** Between two blocks, unless a new line has begun already. */
    endBlock: () => {
      if (!isLineEmpty) breakLine();
    },
    text: () => pieces.join("").trim(),
  };
}

/** How many characters of a text end above `bottom`. */
function shownLength(text: CharacterData, bottom: number): number {
  const range = new Range();
  range.setStart(text, 0);
  const isShown = (length: number) => {
    range.setEnd(text, length);
    return range.getBoundingClientRect().bottom <= bottom + ROUNDING_PX;
  };
  let [low, high] = [0, textLength(text)];
  if (isShown(high)) return high;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (isShown(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
}

type Place = Readonly<{ depth: number; bottom: number; isPreformatted: boolean }>;
type Step = Readonly<{ node: Node; place: Place }> | "end of block";

const isGone = ({ display, visibility, opacity }: CSSStyleDeclaration) =>
  display === "none" || visibility === "hidden" || opacity === "0";

/** The lower edge of what is shown, if the page cuts the element off. */
export function clampOf(element: Element, { overflowY } = getComputedStyle(element)): number {
  if (overflowY !== "hidden" && overflowY !== "clip") return Infinity;
  const { shown, whole } = heightsOf(element);
  return whole > shown + ROUNDING_PX ? boxOf(element).bottom : Infinity;
}

/** What one reading has so far. It lives only as long as the call of `readText`. */
type Progress = {
  readonly lines: ReturnType<typeof createLines>;
  readonly steps: Step[];
  charsLeft: number;
  isCut: boolean;
};

function readWords(progress: Progress, node: CharacterData, { bottom, isPreformatted }: Place) {
  const whole = textLength(node);
  const shown = bottom === Infinity ? whole : shownLength(node, bottom);
  const words = textStart(node, Math.min(shown, progress.charsLeft));
  if (whole > words.length) progress.isCut = true;
  progress.charsLeft -= words.length;
  if (isPreformatted) progress.lines.addPreformatted(words);
  else progress.lines.addWords(words);
}

/** Puts the first child on the list. The end of a block comes after all of its children. */
function enter(progress: Progress, element: Element, place: Place): void {
  const { lines, steps } = progress;
  if (tagName(element) === "br") return lines.breakLine();
  if (tagName(element) === "img") {
    const alt = attribute(element, "alt") ?? "";
    if (alt.length <= EMOJI_MAX_CHARS && EMOJI.test(alt)) lines.addWords(alt);
    return;
  }
  const style = getComputedStyle(element);
  if (isGone(style)) return;
  if (BLOCK_DISPLAY.test(style.display)) {
    lines.endBlock();
    steps.push("end of block");
  }
  const child = firstChild(element);
  if (!child) return;
  const clamp = clampOf(element, style);
  if (place.depth >= DEPTH_MAX) {
    progress.isCut = true;
    return;
  }
  const inside = {
    depth: place.depth + 1,
    bottom: Math.min(place.bottom, clamp),
    isPreformatted: /^(?:pre|break-spaces)/.test(style.whiteSpace),
  };
  steps.push({ node: child, place: inside });
}

/** `bottom` is the lower edge of what is shown, if something around the element cuts it off. */
export function readText(root: Element, maxChars: number, bottom = Infinity): PlainText {
  const start = { node: root, place: { depth: 0, bottom, isPreformatted: false } };
  const progress: Progress = {
    lines: createLines(),
    steps: [start],
    charsLeft: maxChars * READ_FACTOR,
    isCut: false,
  };
  const { lines, steps } = progress;
  let nodesLeft = NODES_MAX_COUNT;
  for (let step = steps.pop(); step; step = steps.pop()) {
    if (step === "end of block") {
      lines.endBlock();
      continue;
    }
    if (nodesLeft === 0 || progress.charsLeft <= 0) {
      progress.isCut = true;
      break;
    }
    nodesLeft -= 1;
    const { node, place } = step;
    const next = node === root ? null : nextSibling(node);
    if (next) steps.push({ node: next, place });
    if (node instanceof Text) readWords(progress, node, place);
    else if (node instanceof Element && (node === root || !matches(node, NOT_TEXT)))
      enter(progress, node, place);
  }
  const text = lines.text();
  return {
    text: cutAt(text, maxChars).trimEnd(),
    isCut: progress.isCut || text.length > maxChars,
  };
}
