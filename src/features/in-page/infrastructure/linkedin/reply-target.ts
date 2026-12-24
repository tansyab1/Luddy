import { attribute, closest, contains, parentElement, some } from "./dom";
import { ACTIONS, COMMENT_CANDIDATE, commentAround, isCommentOf, OPEN_CONTROL } from "./signals";

const CONTROLS_MAX_COUNT = 100;
const DEPTH_MAX = 200;

/** Whether one of the page's IDs in `ids` is on the box or around it, within `limit`. */
function isNamed(composer: Element, ids: readonly string[], limit: Element): boolean {
  let one: Element | null = composer;
  for (let depth = 0; one && one !== limit && depth < DEPTH_MAX; depth += 1) {
    const id = attribute(one, "id");
    if (id && ids.includes(id)) return true;
    one = parentElement(one);
  }
  return false;
}

/**
 * The comment that a reply box answers, or null if that is not certain (AC-010b). An open Reply
 * button counts most, the comment around the box less. Signs that disagree decide nothing: a wrong
 * target would be worse than a question. ASSUMPTION (C1): Reply says `aria-expanded`.
 */
export function replyTarget(post: Element, composer: Element): Element | null {
  const around = commentAround(post, composer);
  if (!around) return null;
  const open = some(post, OPEN_CONTROL, CONTROLS_MAX_COUNT)
    .filter((button) => closest(button, ACTIONS))
    .map((button) => ({
      comment: commentAround(post, button),
      ids: (attribute(button, "aria-controls") ?? "").split(/\s+/).filter(Boolean),
    }));

  const naming = open.filter(({ ids }) => isNamed(composer, ids, post));
  const marked =
    naming.length > 0
      ? naming
      : open.filter(({ ids, comment }) => ids.length === 0 && comment && contains(around, comment));
  const [comment = null, ...rest] = new Set(marked.map((one) => one.comment));
  if (marked.length > 0) {
    return comment && rest.length === 0 && contains(around, comment) ? comment : null;
  }
  const hasAnswers = some(around, COMMENT_CANDIDATE, 1).some((one) => isCommentOf(around, one));
  return hasAnswers ? null : around;
}
