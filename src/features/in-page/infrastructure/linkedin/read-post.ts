import {
  COMMENT_MAX_CHARS,
  COMMENTS_MAX_COUNT,
  PASTED_TEXT_MAX_CHARS,
} from "@/shared/config/limits";
import type { PostContext } from "@/shared/messaging/contracts";
import type { Reading, Target } from "../../domain/page-adapter";
import { attribute, isShown, some } from "./dom";
import { isStillPost, isStillReply } from "./find-posts";
import { type Parts, readParts } from "./parts";
import { replyTarget } from "./reply-target";
import { COMMENT_CANDIDATE, isCommentOf, isOwn, isPrivate } from "./signals";

const COMMENTS_SEEN_MAX_COUNT = 300;
/** Some hold no words. More than this many are not read. */
const COMMENTS_READ_MAX_COUNT = 60;

type Comment = PostContext["comments"][number];
type Loaded = Readonly<{ index: number; parts: Parts }>;

const commentsOf = (post: Element) =>
  some(post, COMMENT_CANDIDATE, COMMENTS_SEEN_MAX_COUNT).filter(
    (one) => isCommentOf(post, one) && isOwn(post, one) && !isPrivate(one) && isShown(one),
  );

/** Two links to one person are the same person. The address itself never leaves this file. */
function personOf(link: Element): string {
  try {
    const { pathname } = new URL(attribute(link, "href") ?? "", location.origin);
    return pathname.toLowerCase().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/** "Author" or "Commenter 1", numbered in the order of the page. */
function createRoles(author: string | null, comments: readonly Loaded[]) {
  const people = [...comments]
    .sort((one, other) => one.index - other.index)
    .map(({ parts }) => personOf(parts.author));
  const others = [...new Set(people.filter((person) => person !== author))];
  return ({ parts }: Loaded): Comment["role"] => {
    const person = personOf(parts.author);
    return person === author ? "Author" : `Commenter ${others.indexOf(person) + 1}`;
  };
}

/** The first comments, or the ones nearest to the answered one. */
function readComments(comments: readonly Element[], target: Element | null): readonly Loaded[] {
  const center = target ? comments.indexOf(target) : 0;
  const order = comments
    .map((comment, index) => ({ comment, index }))
    .filter(({ comment }) => comment !== target)
    .sort((one, other) => Math.abs(one.index - center) - Math.abs(other.index - center));
  const loaded: Loaded[] = [];
  for (const { comment, index } of order.slice(0, COMMENTS_READ_MAX_COUNT)) {
    if (loaded.length === COMMENTS_MAX_COUNT) break;
    const parts = readParts(comment, COMMENT_MAX_CHARS);
    if (parts?.body.text) loaded.push({ index, parts });
  }
  return loaded;
}

function readTarget(comments: readonly Element[], target: Element | null): Loaded | null {
  const parts = target && readParts(target, PASTED_TEXT_MAX_CHARS);
  return target && parts?.body.text ? { index: comments.indexOf(target), parts } : null;
}

const isThere = (target: Target) =>
  target.kind === "post" ? isStillPost(target.post) : isStillReply(target);

/** Null if the target is gone. Nothing is opened, scrolled or requested. */
export function readPost(target: Target): Reading | null {
  if (!isThere(target)) return null;
  const { kind, post, composer } = target;
  const parts = readParts(post, PASTED_TEXT_MAX_CHARS);
  const comments = commentsOf(post);
  const answered = readTarget(comments, kind === "reply" ? replyTarget(post, composer) : null);
  const others = readComments(comments, answered ? (comments[answered.index] ?? null) : null);

  const author = parts && personOf(parts.author);
  const roleOf = createRoles(author, [...others, ...(answered ? [answered] : [])]);
  const wordsOf = (one: Loaded): Comment => ({ role: roleOf(one), text: one.parts.body.text });
  return {
    source: {
      origin: "page",
      text: parts?.body.text ?? "",
      target: answered && wordsOf(answered),
      comments: others.map(wordsOf),
      isShortened: Boolean(parts?.body.isCut || answered?.parts.body.isCut),
      hasMedia: parts?.hasMedia ?? false,
    },
    replyTarget: kind === "post" ? "none" : answered ? "known" : "uncertain",
  };
}
