/**
 * Where a trigger could stand, and what is there already. Only positions are measured: a range
 * around a text gives its place without the text itself, so nothing is read here.
 */
import type { Box, Room, Target } from "../../domain/page-adapter";
import {
  boxOf,
  childElements,
  closest,
  contains,
  firstChild,
  isShown,
  matches,
  nextSibling,
  parentElement,
} from "./dom";
import { frameOf } from "./parts";
import { EDITOR, MEDIA, SOLID } from "./signals";

/** More parts than this in one place: too much is going on there for a trigger. */
const PARTS_MAX_COUNT = 400;
const ANCESTORS_MAX_COUNT = 30;
const BOX_ANCESTORS_MAX_COUNT = 4;
/** Nearer to the edge than the contents by this much, which is the margin that a trigger keeps. */
const MARGIN_PX = 4;

const isEmpty = ({ left, top, right, bottom }: Box) => right <= left || bottom <= top;
const touches = (one: Box, other: Box) =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;

const isClear = (colour: string) => colour === "transparent" || /, 0\)$/.test(colour);

/** The colour that is painted behind the contents of an element. */
function colourBehind(element: Element): string {
  let one: Element | null = element;
  for (let count = 0; one && count < ANCESTORS_MAX_COUNT; count += 1) {
    const { backgroundColor } = getComputedStyle(one);
    if (!isClear(backgroundColor)) return backgroundColor;
    one = parentElement(one);
  }
  return "";
}

/** Whether a person sees the edges of an element: a border, a picture or another colour. */
const hasEdges = (element: Element, behind: string) => {
  const style = getComputedStyle(element);
  return (
    style.backgroundImage !== "none" ||
    style.borderTopWidth !== "0px" ||
    style.borderBottomWidth !== "0px" ||
    (!isClear(style.backgroundColor) && style.backgroundColor !== behind)
  );
};

/** A long text has one box for each line. Above the limit, one box around all of them must do. */
function textBoxes(text: Node): readonly Box[] {
  const range = new Range();
  range.selectNodeContents(text);
  const lines = range.getClientRects();
  return lines.length > PARTS_MAX_COUNT ? [range.getBoundingClientRect()] : [...lines];
}

/**
 * What stands inside `area`. Null if there is more than Luddy looks at. `area` itself may have a
 * border; a bordered part inside it is a thing of its own.
 */
function takenIn(area: Element, own: Element | null): readonly Box[] | null {
  const taken: Box[] = [];
  const steps: Node[] = [area];
  const behind = colourBehind(area);
  let left = PARTS_MAX_COUNT;
  for (let node = steps.pop(); node; node = steps.pop()) {
    if ((left -= 1) < 0) return null;
    const next = node === area ? null : nextSibling(node);
    if (next) steps.push(next);
    if (node instanceof Text) taken.push(...textBoxes(node));
    if (!(node instanceof Element) || node === own || !isShown(node)) continue;
    const child = firstChild(node);
    if (node !== area && (!child || matches(node, `${SOLID},${MEDIA}`) || hasEdges(node, behind))) {
      taken.push(boxOf(node));
    } else if (child) {
      steps.push(child);
    }
  }
  return taken.filter((one) => !isEmpty(one));
}

/** The part of the page around a comment box: its form, or what holds the box and its buttons. */
export function areaOfBox(post: Element, composer: Element): Element {
  const form = closest(composer, "form");
  if (form && form !== post && contains(post, form)) return form;
  let area = composer;
  for (let count = 0; count < BOX_ANCESTORS_MAX_COUNT; count += 1) {
    const parent = parentElement(area);
    if (!parent || parent === post || !contains(post, parent)) break;
    area = parent;
    if (childElements(area).length > 1) break;
  }
  return area;
}

/** The part of a box in which its contents stand, so that the trigger is in line with them. */
function insideOf(element: Element): Box {
  const { left, top, right, bottom } = boxOf(element);
  const style = getComputedStyle(element);
  const inset = (side: "Left" | "Right") => {
    const padding = parseFloat(style[`padding${side}`]) || 0;
    const border = parseFloat(style[`border${side}Width`]) || 0;
    return Math.max(0, padding + border - MARGIN_PX);
  };
  return { left: left + inset("Left"), top, right: right - inset("Right"), bottom };
}

/** A row as wide as what holds it, because a bar can be as narrow as its buttons. */
const rowOf = (part: Element, around: Element): Box => {
  const [{ top, bottom }, { left, right }] = [boxOf(part), insideOf(around)];
  return { left, top, right, bottom };
};

const isRightToLeft = (element: Element) => getComputedStyle(element).direction === "rtl";

function roomAtBox(post: Element, composer: Element, own: Element | null): Room | null {
  const area = areaOfBox(post, composer);
  // The box alone has no free place: what looks empty there is where the user types.
  if (matches(area, EDITOR)) return null;
  const taken = takenIn(area, own);
  if (!taken) return null;
  return {
    anchor: area,
    rows: [insideOf(area)],
    taken,
    isRightToLeft: isRightToLeft(area),
  };
}

function roomOnPost(post: Element, own: Element | null): Room | null {
  const frame = frameOf(post);
  const around = frame && parentElement(frame.actions);
  if (!frame || !around) return null;
  const rows = [rowOf(frame.actions, around), rowOf(frame.header, around)];
  // The row can reach over neighbours of the bar, so those are measured too.
  const taken: Box[] = [];
  const parts = childElements(around);
  if (parts.length > PARTS_MAX_COUNT) return null;
  for (const part of parts) {
    if (part === own) continue;
    const isBeside = part !== frame.actions && part !== frame.header;
    if (isBeside && !rows.some((row) => touches(row, boxOf(part)))) continue;
    const found = takenIn(part, own);
    if (!found) return null;
    taken.push(...found);
    if (taken.length > PARTS_MAX_COUNT) return null;
  }
  return { anchor: frame.actions, rows, taken, isRightToLeft: isRightToLeft(around) };
}

export function findRoom({ post, composer }: Target, own: Element | null): Room | null {
  return composer ? roomAtBox(post, composer, own) : roomOnPost(post, own);
}
