import type { Target } from "../../domain/page-adapter";
import { classifyPage } from "./classify";
import { closest, contains, isConnected, isShown, some } from "./dom";
import {
  commentAround,
  EDITOR,
  hasPostAddress,
  hasPostStructure,
  hasRole,
  isAdvertisement,
  isComment,
  isLabelledEditor,
  isOwn,
  isPrivate,
  POST_CANDIDATE,
  REGION,
} from "./signals";

// A page can hold any number of anything. Beyond these numbers Luddy looks no further.
const CANDIDATES_MAX_COUNT = 2_000;
/** Searches below an element, for each scan. Each one can walk through the whole page. */
const STRUCTURE_CHECKS_MAX_COUNT = 300;
const EDITORS_MAX_COUNT = 50;

const hasPosts = () => ["feed", "post"].includes(classifyPage());

/**
 * Two signals must agree. The third one costs more, so it is asked only if it decides. The checks
 * that walk up the page come last: in a deeply nested page they cost the most.
 */
function isPost(element: Element, mayCheckStructure: () => boolean): boolean {
  if (isComment(element)) return false;
  const [role, address] = [hasRole(element), hasPostAddress(element)];
  if (!role && !address) return false;
  if (!(role && address) && !(mayCheckStructure() && hasPostStructure(element))) return false;
  return closest(element, REGION) !== null && !isPrivate(element) && !isAdvertisement(element);
}

/** In the order of the page. A post inside another one belongs to that one. */
export function* findPosts(): Generator<Element | null, void> {
  if (!hasPosts()) return;
  let checks = 0;
  const mayCheckStructure = () => (checks += 1) <= STRUCTURE_CHECKS_MAX_COUNT;
  let last: Element | null = null;
  for (const candidate of some(document, POST_CANDIDATE, CANDIDATES_MAX_COUNT)) {
    const isNew = isConnected(candidate) && !(last && contains(last, candidate));
    if (isNew && isPost(candidate, mayCheckStructure)) {
      last = candidate;
      yield candidate;
    } else {
      yield null;
    }
  }
}

/** Every box of the post that a person can type into, in the order of the page. */
export const editorsOf = (post: Element): readonly Element[] =>
  some(post, EDITOR, EDITORS_MAX_COUNT).filter(
    (editor) =>
      isOwn(post, editor) && isLabelledEditor(editor) && !isPrivate(editor) && isShown(editor),
  );

/** Whether an element that was a post is still one. */
export const isStillPost = (post: Element) =>
  isConnected(post) && hasPosts() && isPost(post, () => true);

export function findTargets(post: Element): readonly Target[] {
  if (!isStillPost(post)) return [];
  const editors = editorsOf(post).map((composer) => ({
    composer,
    comment: commentAround(post, composer),
  }));
  const own = editors.filter(({ comment }) => !comment);
  // Two boxes that could both be the post's: none is taken.
  const composer = own.length === 1 && own[0] ? own[0].composer : null;
  const replies = editors.flatMap(({ composer, comment }): readonly Target[] =>
    comment ? [{ kind: "reply", post, composer, comment }] : [],
  );
  return [{ kind: "post", post, composer }, ...replies];
}

/** Whether a reply box is still where it was when it was found. */
export const isStillReply = ({ post, composer, comment }: Extract<Target, { kind: "reply" }>) =>
  isStillPost(post) &&
  editorsOf(post).includes(composer) &&
  commentAround(post, composer) === comment;
