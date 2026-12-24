/** Where the card stands. Only structure and positions are looked at, never text. */
import type { Target } from "../../domain/page-adapter";
import { boxOf, contains, elementAt, parentElement } from "./dom";
import { actionsOf } from "./parts";
import { areaOfBox } from "./room";

/** The narrowest card (IP2). Where a box has less, the card takes the width of what is around it. */
const CARD_MIN_WIDTH_PX = 280;
const ANCESTORS_MAX_COUNT = 30;
/** Something that covers more of the window than this is not a bar. */
const BAR_MAX_SHARE = 0.4;

/** Whether the next element would stand below, and not beside. */
function stacks(parent: Element): boolean {
  const { display, flexDirection } = getComputedStyle(parent);
  if (display.includes("flex")) return flexDirection.startsWith("column");
  return !/grid|inline|table|contents/.test(display);
}

function widthInside(parent: Element): number {
  const style = getComputedStyle(parent);
  const sides = [
    style.paddingLeft,
    style.paddingRight,
    style.borderLeftWidth,
    style.borderRightWidth,
  ];
  return sides.reduce((width, side) => width - (parseFloat(side) || 0), boxOf(parent).width);
}

export function findCardPlace({ post, composer }: Target): Element | null {
  let place = composer ? areaOfBox(post, composer) : actionsOf(post);
  if (!place || !contains(post, place)) return null;
  for (let count = 0; count < ANCESTORS_MAX_COUNT; count += 1) {
    const parent = parentElement(place);
    if (!parent || parent === post) break;
    if (stacks(parent) && widthInside(parent) >= CARD_MIN_WIDTH_PX) break;
    place = parent;
  }
  return place;
}

/** Null if there is no bar now. One can still come when the page scrolls. */
export function topInset(): number | null {
  let one = elementAt(window.innerWidth / 2, 1);
  for (let count = 0; one && count < ANCESTORS_MAX_COUNT; count += 1) {
    const { bottom } = boxOf(one);
    const isBar = /sticky|fixed/.test(getComputedStyle(one).position);
    if (isBar) return bottom > 0 && bottom <= window.innerHeight * BAR_MAX_SHARE ? bottom : null;
    one = parentElement(one);
  }
  return null;
}
