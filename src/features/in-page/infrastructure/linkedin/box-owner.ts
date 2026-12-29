/**
 * Whose box is this? A draft for the post in a reply to a person would be bad, and so would one in
 * another form. So a box is the post's only with a positive sign, and never against a sign that it
 * belongs to a comment. Everything else is unclear, and then nothing is inserted (R-008).
 */
import { all, attribute, closest, contains, isBefore, matches, parentElement, some } from "./dom";
import { actionsOf } from "./parts";
import {
  BUTTON,
  COMMENT_BUTTON_INDEX,
  COMMENT_CANDIDATE,
  COMMENT_LABEL,
  commentAround,
  hasPostAddress,
} from "./signals";

const CONTROLS_MAX_COUNT = 100;
const COMMENTS_MAX_COUNT = 50;
const DEPTH_MAX = 200;

export const idsOf = (button: Element) =>
  (attribute(button, "aria-controls") ?? "").split(/\s+/).filter(Boolean);

/** Whether one of the page's IDs in `ids` is on the box or around it, within `limit`. */
export function isNamed(composer: Element, ids: readonly string[], limit: Element): boolean {
  let one: Element | null = composer;
  for (let depth = 0; one && one !== limit && depth < DEPTH_MAX; depth += 1) {
    const id = attribute(one, "id");
    if (id && ids.includes(id)) return true;
    one = parentElement(one);
  }
  return false;
}

/** One sign of a comment is enough here, although a comment needs two to be recognised. */
function isInAnyComment(post: Element, element: Element): boolean {
  const holder = closest(element, COMMENT_CANDIDATE);
  return holder !== null && holder !== post && contains(post, holder);
}

const hasCommentLabel = (box: Element) => {
  const form = closest(box, "form");
  return matches(box, COMMENT_LABEL) || (form !== null && matches(form, COMMENT_LABEL));
};

/** Whether the box stands below the actions of the post, before any comment. */
function isRightBelow(post: Element, actions: Element, box: Element): boolean {
  if (!isBefore(actions, box)) return false;
  return !some(post, COMMENT_CANDIDATE, COMMENTS_MAX_COUNT).some(
    (one) => !hasPostAddress(one) && isBefore(actions, one) && isBefore(one, box),
  );
}

/** The comment that holds the box, `post`, or `unclear`. */
export function ownerOf(post: Element, box: Element): Element | "post" | "unclear" {
  const comment = commentAround(post, box);
  if (comment) return comment;
  if (isInAnyComment(post, box)) return "unclear";

  const naming = some(post, `:is(${BUTTON})[aria-controls]`, CONTROLS_MAX_COUNT).filter((button) =>
    isNamed(box, idsOf(button), post),
  );
  if (naming.some((button) => isInAnyComment(post, button))) return "unclear";
  const actions = actionsOf(post);
  const commentButton = actions && all(actions, BUTTON)[COMMENT_BUTTON_INDEX];
  if (!actions || !commentButton) return "unclear";
  if (naming.includes(commentButton)) return "post";
  if (naming.length > 0 || !isRightBelow(post, actions, box)) return "unclear";
  const isOpen = attribute(commentButton, "aria-expanded") === "true";
  return isOpen || hasCommentLabel(box) ? "post" : "unclear";
}
