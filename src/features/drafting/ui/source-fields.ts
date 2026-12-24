/** Between the fields that the user sees and the text of a request. */
import { COMMENT_MAX_CHARS, COMMENTS_MAX_COUNT } from "@/shared/config/limits";
import { cutAt } from "@/shared/lib/text-budget";
import { visibleText } from "@/shared/lib/visible-text";
import type { Incoming, PostContext, Workspace } from "@/shared/messaging/contracts";

export type Task = Workspace["task"];
export type SourceFields = Readonly<{
  task: Task;
  post: string;
  target: string;
  /** With an empty line between two comments. */
  comments: string;
}>;
/** The text as Luddy got it, before the user changed anything. */
export type Base = Readonly<{ task: Task; source: PostContext | null }>;

const EMPTY_LINE = /\n[^\S\n]*\n\s*/;
/** Who wrote a pasted comment is not known, and Luddy does not ask. */
const UNKNOWN_ROLE = "Commenter";

const joined = (comments: PostContext["comments"]) => comments.map(({ text }) => text).join("\n\n");

export const fieldsOf = ({ task, source }: Base): SourceFields => ({
  task,
  post: source?.text ?? "",
  target: source?.target?.text ?? "",
  comments: source ? joined(source.comments) : "",
});

/** A page says by its text what it is about. For a selection, the choice of the user stays. */
export const baseOf = (source: PostContext, chosen: Task): Base => ({
  source,
  task: source.target ? "reply" : source.origin === "page" ? "comment" : chosen,
});

/** Text without a word says nothing. It must not empty a field or hide stored work. */
export const withWords = (incoming: Incoming | null): Incoming | null => {
  const { text = "", target = null } = incoming?.source ?? {};
  return incoming?.source && text.trim() === "" && target === null ? null : incoming;
};

/**
 * Text of the card in the page, not of a right-click: only the card names a page or a comment. The
 * user of the card may not know that something was typed in the panel.
 */
export const isOfCard = ({ origin, target }: PostContext) => origin === "page" || target !== null;

export const firstBase = (workspace: Workspace | null, incoming: Incoming | null): Base =>
  incoming?.source
    ? baseOf(incoming.source, "comment")
    : { task: workspace?.task ?? "comment", source: workspace?.source ?? null };

/** What the worker keeps of the fields. The fields themselves stay as the user has filled them. */
const cleaned = ({ task, post, target, comments }: SourceFields): SourceFields => ({
  task,
  post: visibleText(post),
  target: visibleText(target),
  comments: visibleText(comments),
});

/** Whether both say the same to the user. Stored text has lost the signs that nobody sees. */
export function isSame(first: SourceFields, second: SourceFields): boolean {
  const [one, other] = [cleaned(first), cleaned(second)];
  return (
    one.task === other.task &&
    one.post === other.post &&
    one.target === other.target &&
    one.comments === other.comments
  );
}

/** What a person sees on the screen, and nothing else. Text that nobody touched keeps its roles. */
export function sourceFrom(fields: SourceFields, { task, source }: Base): PostContext {
  const { post, target, comments } = cleaned(fields);
  const isReply = fields.task === "reply";
  const known = source && joined(source.comments) === comments ? source.comments : null;
  const split = comments
    .split(EMPTY_LINE)
    .map((text) => text.trim())
    .filter((text) => text !== "");
  // Once the user has changed it, the note belongs beside it, also after the panel was closed.
  const isTouched = !isSame(fields, fieldsOf({ task, source }));
  const origin = source?.origin ?? "pasted";
  return {
    origin: origin === "page" && isTouched ? "pasted" : origin,
    text: post,
    target:
      isReply && target.trim() !== ""
        ? { role: source?.target?.text === target ? source.target.role : null, text: target }
        : null,
    comments: known ?? split.map((text) => ({ role: UNKNOWN_ROLE, text })),
    isShortened: source?.isShortened ?? false,
    hasMedia: source?.hasMedia ?? false,
  };
}

/** A request holds no more. The notice about it comes from the whole text. */
export const withinContract = (source: PostContext): PostContext => ({
  ...source,
  comments: source.comments
    .slice(0, COMMENTS_MAX_COUNT)
    .map((comment) => ({ ...comment, text: cutAt(comment.text, COMMENT_MAX_CHARS) }))
    .filter(({ text }) => text !== ""),
});
