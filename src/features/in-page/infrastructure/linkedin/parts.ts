/**
 * Tells the parts of a post or comment apart: who wrote it, its text, and its actions.
 *
 * Names must stay in the page (NR-125), so a text is taken only from where it is expected: after the
 * link to its author and before the actions. If either is missing, there is no text. ASSUMPTION: the
 * order author, text, actions is a guess (open risk C1).
 */
import {
  boxOf,
  childElements,
  closest,
  contains,
  first,
  isShown,
  matches,
  parentElement,
  some,
} from "./dom";
import {
  ACTIONS,
  BUTTON,
  CLOSED_CONTROL,
  isDirectly,
  isPrivate,
  MEDIA,
  PROFILE_LINK,
  TEXT_BLOCK,
} from "./signals";
import { areaAround, cutAt, type PlainText, readText } from "./text";

const SEARCH_MAX_COUNT = 50;
const PARTS_MAX_COUNT = 200;
const DEPTH_MAX = 200;
const LABEL_MAX_CHARS = 40;
/** Smaller pictures are signs, such as the ones beside the number of reactions. */
const PICTURE_MIN_PX = 48;
const MORE_LABEL = /^(?:…|\.\.\.)|\bmore$/i;

export type Frame = Readonly<{
  /** Everything about the author, down to the text. */
  header: Element;
  actions: Element;
  /** What stands between the two, in the order of the page. */
  between: readonly Element[];
}>;

const ownFirst = (holder: Element, selector: string) =>
  some(holder, selector, SEARCH_MAX_COUNT).find((one) => isDirectly(holder, one)) ?? null;

/** The elements after `start` up to the one that holds `end`, then inside that one, and so on. */
function partsBetween(start: Element, end: Element): Element[] | null {
  const parts: Element[] = [];
  let level = parentElement(start);
  let hasStarted = false;
  while (level && parts.length < PARTS_MAX_COUNT) {
    const children = childElements(level);
    let next: Element | null = null;
    for (let index = 0; index < children.length && !next; index += 1) {
      const child = children[index];
      if (!child) break;
      if (contains(child, end)) next = hasStarted ? child : null;
      else if (child === start) hasStarted = true;
      else if (hasStarted) parts.push(child);
      if (parts.length >= PARTS_MAX_COUNT) return null;
    }
    if (next === end) return parts;
    level = next;
  }
  return null;
}

export const actionsOf = (holder: Element) => ownFirst(holder, ACTIONS);

/** Null if the author or the actions cannot be found. */
export function frameOf(holder: Element): Frame | null {
  const link = ownFirst(holder, PROFILE_LINK);
  const actions = actionsOf(holder);
  if (!link || !actions || contains(actions, link)) return null;
  let header = link;
  for (let depth = 0; depth < DEPTH_MAX; depth += 1) {
    const parent = parentElement(header);
    if (!parent || !contains(holder, parent)) return null;
    if (contains(parent, actions)) {
      const between = partsBetween(header, actions);
      return between && { header, actions, between };
    }
    header = parent;
  }
  return null;
}

// Text or details about a person
const within = (part: Element, selector: string, max = SEARCH_MAX_COUNT) => [
  ...(matches(part, selector) ? [part] : []),
  ...some(part, selector, max),
];

const isInside = (part: Element, element: Element, selector: string) => {
  const around = closest(element, selector);
  return around !== null && contains(part, around);
};

/** The outermost ones only. */
const blocksIn = (part: Element) => {
  const blocks = within(part, TEXT_BLOCK).filter(
    (one) => !isInside(part, one, `${BUTTON},form,[contenteditable]`) && !isPrivate(one),
  );
  return blocks.filter((one) => !blocks.some((other) => other !== one && contains(other, one)));
};

/**
 * Whether a part names a person as a detail of the page: a link around a text block, or a link that
 * is in no text block. A link inside a text block is a mention, and those words belong to the text.
 */
function isAboutPerson(part: Element): boolean {
  const blocks = blocksIn(part);
  return within(part, PROFILE_LINK).some((link) => {
    const block = blocks.find((one) => one !== link && contains(one, link));
    if (!block || first(link, TEXT_BLOCK)) return true;
    // A block that holds nothing but the link is a name too.
    return readText(block, LABEL_MAX_CHARS).text === readText(link, LABEL_MAX_CHARS).text;
  });
}

const isPicture = (element: Element) => {
  if (closest(element, TEXT_BLOCK)) return false;
  const { width, height } = boxOf(element);
  const isMeasured = width > 0 || height > 0;
  return isShown(element) && !(isMeasured && width < PICTURE_MIN_PX && height < PICTURE_MIN_PX);
};

const hasMoreControl = (part: Element) =>
  first(part, CLOSED_CONTROL) !== null ||
  some(part, BUTTON, SEARCH_MAX_COUNT).some((button) =>
    MORE_LABEL.test(readText(button, LABEL_MAX_CHARS).text),
  );

/** The blocks that could be words of the author: not a link card, a caption or a quoted post. */
const wordsIn = (holder: Element, part: Element) =>
  blocksIn(part).filter(
    (one) => isShown(one) && isDirectly(holder, one) && !isInside(part, one, `a,${MEDIA}`),
  );

const haveOneParent = ([first, ...others]: readonly Element[]) =>
  others.every((one) => first && parentElement(one) === parentElement(first));

/**
 * The part with the text, or null if nothing decides which one it is: a name or a headline would look
 * the same, and must not be sent (NR-125). The page's own control for the rest of a text decides.
 * Without it, there must be one candidate, below a group with the name of the author.
 */
function bodyOf(holder: Element, header: Element, parts: readonly Element[]): Element | null {
  const candidates = parts.filter((part) => haveOneParent(wordsIn(holder, part)));
  const decided = candidates.filter(hasMoreControl);
  if (decided.length > 0) return decided.length === 1 ? (decided[0] ?? null) : null;
  const isGroup = !matches(header, PROFILE_LINK) && readText(header, LABEL_MAX_CHARS).text !== "";
  return isGroup && parts.length === 1 ? (candidates[0] ?? null) : null;
}

export type Parts = Readonly<{
  /** The link to whoever wrote it. */
  author: Element;
  body: PlainText;
  hasMedia: boolean;
}>;

/** Reads text, so only after the user has activated Luddy. */
export function readParts(holder: Element, maxChars: number): Parts | null {
  const frame = frameOf(holder);
  if (!frame) return null;
  const { header, between } = frame;
  const shown = between.filter(isShown);
  const others = shown.filter((part) => !isAboutPerson(part));
  const part = bodyOf(
    holder,
    header,
    others.filter((one) => wordsIn(holder, one).length > 0),
  );
  const before = part ? shown.slice(0, shown.indexOf(part)) : [];
  const nearest = [header, ...before.filter(isAboutPerson)].at(-1) ?? header;
  const author = within(nearest, PROFILE_LINK)[0];
  if (!author) return null;
  const hasMedia = others.some((one) => within(one, MEDIA).some(isPicture));
  if (!part) return { author, body: { text: "", isCut: false }, hasMedia };

  const texts = wordsIn(holder, part).map((block) =>
    readText(block, maxChars, areaAround(holder, block)),
  );
  const text = texts
    .map((one) => one.text)
    .filter(Boolean)
    .join("\n");
  const isCut = texts.some((one) => one.isCut) || text.length > maxChars || hasMoreControl(part);
  return { author, body: { text: cutAt(text, maxChars).trimEnd(), isCut }, hasMedia };
}
