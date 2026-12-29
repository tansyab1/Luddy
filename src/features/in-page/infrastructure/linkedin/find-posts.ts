import type { Target } from "../../domain/page-adapter";
import { ownerOf } from "./box-owner";
import { classifyPage } from "./classify";
import { closest, contains, isConnected, isShown, some } from "./dom";
import {
  EDITOR,
  hasPostAddress,
  hasPostStructure,
  hasRole,
  identityOf,
  isAdvertisement,
  isComment,
  isLabelledEditor,
  isOwn,
  isPrivate,
  POST_CANDIDATE,
  REGION,
} from "./signals";
import { replyTarget } from "./reply-target";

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

/** The box of the post itself. Two that could both be it are unclear, and none is taken. */
export function ownBoxOf(post: Element): Element | "closed" | "unclear" {
  const owners = editorsOf(post).map((box) => ({ box, owner: ownerOf(post, box) }));
  const [own, second] = owners.filter(({ owner }) => owner === "post");
  if (own) return second ? "unclear" : own.box;
  return owners.some(({ owner }) => owner === "unclear") ? "unclear" : "closed";
}

const UNCLEAR = "unclear";

/**
 * One box can answer each comment of its thread, so the answered one belongs to the name. Null if one
 * of the three has no name.
 */
function replyIdentity(post: Element, comment: Element, composer: Element): string | null {
  const answered = replyTarget(post, composer);
  const names = [post, comment, ...(answered ? [answered] : [])].map(identityOf);
  if (names.includes(null)) return null;
  return (answered ? names : [...names, UNCLEAR]).join(" ");
}

/** Whether Luddy knows for certain what a text in the box of this target would answer. */
export const isCertain = ({ kind, identity }: Target) =>
  identity !== null && !(kind === "reply" && identity.endsWith(` ${UNCLEAR}`));

export function findTargets(post: Element): readonly Target[] {
  if (!isStillPost(post)) return [];
  const own = ownBoxOf(post);
  const composer = typeof own === "string" ? null : own;
  const replies = editorsOf(post).flatMap((composer): readonly Target[] => {
    const comment = ownerOf(post, composer);
    if (typeof comment === "string") return [];
    const identity = replyIdentity(post, comment, composer);
    return [{ kind: "reply", post, composer, comment, identity }];
  });
  return [{ kind: "post", post, composer, identity: identityOf(post) }, ...replies];
}

/** Whether a target is still the same post or comment, with its reply box where it was. */
export function isStillThere(target: Target): boolean {
  const { post, identity } = target;
  if (!isStillPost(post)) return false;
  if (target.kind === "post") return identityOf(post) === identity;
  const { composer, comment } = target;
  return (
    replyIdentity(post, comment, composer) === identity &&
    editorsOf(post).includes(composer) &&
    ownerOf(post, composer) === comment
  );
}

/** Whether it is certain that the same place now stands for something else. */
export function isAnotherNow(target: Target): boolean {
  const now = findTargets(target.post).find((one) =>
    target.kind === "post"
      ? one.kind === "post"
      : one.kind === "reply" && one.composer === target.composer,
  );
  return now !== undefined && isCertain(now) && now.identity !== target.identity;
}
