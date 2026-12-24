/**
 * The words that a person sees in an element, as plain text. Hidden parts are left out, and so is
 * everything that the page cuts off below a clamp (R-003). The amount of work is limited, whatever
 * the page puts there.
 *
 * KNOWN LIMIT: words in the colour of their background, below another element, behind a mask or a
 * filter, or cut out by an unusual shape count as seen. The card shows the text before it is sent.
 */
import {
  attribute,
  boxOf,
  firstChild,
  heightsOf,
  matches,
  nextSibling,
  parentElement,
  tagName,
  textLength,
  textStart,
} from "./dom";
import { NOT_TEXT } from "./signals";
import { visibleText } from "@/shared/lib/visible-text";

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

/** The part of the page in which something can be seen. Without edges: nothing cuts it off. */
export type Area = Readonly<{ left: number; top: number; right: number; bottom: number }>;
const EVERYWHERE: Area = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };

const overlapOf = (one: Area, other: Area): Area => ({
  left: Math.max(one.left, other.left),
  top: Math.max(one.top, other.top),
  right: Math.min(one.right, other.right),
  bottom: Math.min(one.bottom, other.bottom),
});

/** Whether something of the text is in the area. A sliver of a pixel is no text that a person reads. */
function isInArea(text: CharacterData, area: Area): boolean {
  if (area.left === -Infinity) return true;
  const range = new Range();
  range.selectNodeContents(text);
  const { left, right, top, bottom } = overlapOf(range.getBoundingClientRect(), area);
  return right - left > ROUNDING_PX && bottom - top > ROUNDING_PX;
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

type Place = Readonly<{
  depth: number;
  area: Area;
  isPreformatted: boolean;
  /** Letters without a size or a colour. A part inside can have its own again. */
  isBlank: boolean;
}>;
type Step = Readonly<{ node: Node; place: Place }> | "end of block";

const FAINT_OPACITY = 0.05;
/** Half from each side, or a shape without a size, leaves nothing. */
const CUT_AWAY = /^(?:inset\((?:[5-9]\d|\d{3,})(?:\.\d+)?%|(?:circle|ellipse)\(0(?!\.))/;
const CLEAR = /^(?:transparent$|rgba\(.*, 0\)$)/;

function isGone(style: CSSStyleDeclaration): boolean {
  const { display, visibility, opacity, clipPath = "", clip = "" } = style;
  return (
    display === "none" ||
    ["hidden", "collapse"].includes(visibility) ||
    (opacity !== "" && Number(opacity) < FAINT_OPACITY) ||
    style.getPropertyValue("content-visibility") === "hidden" ||
    CUT_AWAY.test(clipPath) ||
    // Only used to hide words from the eyes, and only with a position out of the flow.
    (clip.startsWith("rect") && ["absolute", "fixed"].includes(style.position))
  );
}

const isBlank = (style: CSSStyleDeclaration) =>
  parseFloat(style.fontSize) === 0 ||
  CLEAR.test(style.color) ||
  CLEAR.test(style.getPropertyValue("-webkit-text-fill-color"));

const cutsOff = (overflow: string) => overflow === "hidden" || overflow === "clip";

/** What is shown inside an element, if the page cuts it off. */
function areaOf(element: Element, style: CSSStyleDeclaration): Area {
  const { overflowX, overflowY, display } = style;
  if (display === "inline" || !(cutsOff(overflowX) || cutsOff(overflowY))) return EVERYWHERE;
  const { shown, whole } = heightsOf(element);
  const box = boxOf(element);
  const isMeasured = box.width > 0 || box.height > 0 || whole > 0;
  return {
    ...EVERYWHERE,
    ...(cutsOff(overflowX) && isMeasured && { left: box.left, right: box.right }),
    ...(cutsOff(overflowY) && whole > shown + ROUNDING_PX && { bottom: box.bottom }),
  };
}

const NOWHERE: Area = { left: 0, top: 0, right: 0, bottom: 0 };

/** Where words of a block can be seen: inside the post, and inside everything between the two. */
export function areaAround(holder: Element, block: Element): Area {
  const { left, top, right, bottom, width } = boxOf(holder);
  // Without a layout nothing can be measured, and then only styles count.
  let area = width > 0 ? { left, top, right, bottom } : EVERYWHERE;
  let one = parentElement(block);
  for (let depth = 0; one && depth < DEPTH_MAX; depth += 1) {
    const style = getComputedStyle(one);
    if (isGone(style)) return NOWHERE;
    area = overlapOf(area, areaOf(one, style));
    if (one === holder) break;
    one = parentElement(one);
  }
  return area;
}

/** What one reading has so far. It lives only as long as the call of `readText`. */
type Progress = {
  readonly lines: ReturnType<typeof createLines>;
  readonly steps: Step[];
  charsLeft: number;
  isCut: boolean;
};

function readWords(progress: Progress, node: CharacterData, place: Place) {
  const { area, isPreformatted } = place;
  if (place.isBlank || !isInArea(node, area)) return;
  const { bottom } = area;
  const whole = textLength(node);
  const shown = bottom === Infinity ? whole : shownLength(node, bottom);
  const words = textStart(node, Math.min(shown, progress.charsLeft));
  if (whole > words.length) progress.isCut = true;
  progress.charsLeft -= words.length;
  const visible = visibleText(words);
  if (isPreformatted) progress.lines.addPreformatted(visible);
  else progress.lines.addWords(visible);
}

/** Puts the first child on the list. The end of a block comes after all of its children. */
function enter(progress: Progress, element: Element, place: Place): void {
  const { lines, steps } = progress;
  if (tagName(element) === "br") return lines.breakLine();
  if (tagName(element) === "img") {
    const alt = attribute(element, "alt") ?? "";
    if (alt.length <= EMOJI_MAX_CHARS && EMOJI.test(alt)) lines.addWords(visibleText(alt));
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
  if (place.depth >= DEPTH_MAX) {
    progress.isCut = true;
    return;
  }
  const inside = {
    depth: place.depth + 1,
    area: overlapOf(place.area, areaOf(element, style)),
    isPreformatted: /^(?:pre|break-spaces)/.test(style.whiteSpace),
    isBlank: isBlank(style),
  };
  steps.push({ node: child, place: inside });
}

/** `area` is where words can be seen, if something around the element cuts them off. */
export function readText(root: Element, maxChars: number, area = EVERYWHERE): PlainText {
  const place = { depth: 0, area, isPreformatted: false, isBlank: false };
  const start = { node: root, place };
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
