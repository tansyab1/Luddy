/**
 * How much of a text one request may hold, and what is left out if there is more (architecture
 * §7.4). It only decides: whoever sends must first tell the user what `leftOut` says (R-031).
 */
import {
  ANSWER_RESERVE_TOKENS,
  BYTES_PER_TOKEN_ESTIMATE,
  COMMENT_MAX_CHARS,
  COMMENTS_MAX_COUNT,
  SENT_TEXT_MAX_CHARS,
} from "@/shared/config/limits";

export type Budget = Readonly<{
  /** For the post and the comments. */
  maxChars: number;
  /** For every text of the request. Null: the model has room for more than Luddy ever sends. */
  maxBytes: number | null;
}>;

export type SourceText = Readonly<{
  /** Empty for a reply whose post is not visible. */
  post: string;
  /** The comment that is being answered. Never shortened. */
  target: string | null;
  /** The nearest to the target first. */
  comments: readonly string[];
  /** The user's writing samples, the most important first. */
  samples: readonly string[];
  /** A draft that is being adjusted. Never shortened. */
  draft: string | null;
}>;

export type LeftOut = Readonly<{
  isPostShortened: boolean;
  comments: number;
  shortenedComments: number;
  samples: number;
}>;

export type FitResult =
  | Readonly<{
      status: "fits";
      text: SourceText;
      leftOut: LeftOut;
      /** Whether post or comment text is missing, which the user must learn before sending. */
      isPartial: boolean;
    }>
  /** Not even the parts that must stay whole fit. Nothing may be sent (E14). */
  | Readonly<{ status: "too-long" }>;

const encoder = new TextEncoder();
export const bytesOf = (text: string) => encoder.encode(text).length;
/** Texts travel as JSON strings, where a quote or a line break takes two bytes. */
export const sentBytesOf = (text: string) => bytesOf(JSON.stringify(text));
/** Takes the same room as a text of which only `sentBytesOf` is known. The quotes count. */
export const standInFor = (sentBytes: number) => "x".repeat(Math.max(0, sentBytes - 2));

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The longest beginning of at most `length` code units that ends between two visible signs. */
export function cutAt(text: string, length: number): string {
  if (text.length <= length) return text;
  return text.slice(0, graphemes.segment(text).containing(length)?.index ?? 0);
}

/** The longest such beginning that takes at most `maxBytes`. */
function cutToBytes(text: string, maxBytes: number): string {
  let fits = 0;
  let tooLong = text.length + 1;
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2);
    if (sentBytesOf(cutAt(text, middle)) <= maxBytes) fits = middle;
    else tooLong = middle;
  }
  return cutAt(text, fits);
}

type LocalModel = Readonly<{
  contextTokens: number;
  /** Instructions, answer schema and voice settings, but not the writing samples. */
  fixedParts: readonly string[];
}>;

/** `model` is null for a cloud model. */
export function textBudget(model: LocalModel | null): Budget {
  if (!model) return { maxChars: SENT_TEXT_MAX_CHARS, maxBytes: null };
  const tokens = model.contextTokens - ANSWER_RESERVE_TOKENS;
  const bytes = tokens * BYTES_PER_TOKEN_ESTIMATE - bytesOf(model.fixedParts.join(""));
  return { maxChars: SENT_TEXT_MAX_CHARS, maxBytes: Math.max(0, bytes) };
}

/** How many of `texts`, from the first on, fit into `room`. */
function countThatFit(
  texts: readonly string[],
  room: number,
  sizeOf: (text: string) => number,
): number {
  let left = room;
  const firstOut = texts.findIndex((text) => {
    left -= sizeOf(text);
    return left < 0;
  });
  return firstOut === -1 ? texts.length : firstOut;
}

/** The limits in characters: first the target, then the post, then the nearest comments. */
function withinChars(source: SourceText, maxChars: number): SourceText {
  const room = maxChars - (source.target?.length ?? 0);
  const post = cutAt(source.post, Math.max(0, room));
  const comments = source.comments
    .slice(0, COMMENTS_MAX_COUNT)
    .map((comment) => cutAt(comment, COMMENT_MAX_CHARS));
  const count = countThatFit(comments, room - post.length, ({ length }) => length);
  return { ...source, post, comments: comments.slice(0, count) };
}

/** Leaves out samples from the last one, then the furthest comments, then the end of the post. */
function withinBytes(source: SourceText, maxBytes: number): SourceText | null {
  const { post, target, comments, samples, draft } = source;
  const whole = [target, draft].filter((text) => text !== null);
  const room = whole.reduce((left, text) => left - sentBytesOf(text), maxBytes);
  const forComments = room - sentBytesOf(post);
  if (forComments < 0) {
    const start = cutToBytes(post, room);
    return start === "" ? null : { ...source, post: start, comments: [], samples: [] };
  }
  const commentCount = countThatFit(comments, forComments, sentBytesOf);
  const kept = comments.slice(0, commentCount);
  if (commentCount < comments.length) return { ...source, comments: kept, samples: [] };
  const forSamples = kept.reduce((left, text) => left - sentBytesOf(text), forComments);
  return { ...source, samples: samples.slice(0, countThatFit(samples, forSamples, sentBytesOf)) };
}

export function fitText(source: SourceText, { maxChars, maxBytes }: Budget): FitResult {
  if ((source.target?.length ?? 0) > maxChars) return { status: "too-long" };
  const short = withinChars(source, maxChars);
  // A draft about a post of which nothing is left would be made up.
  if (short.post === "" && source.post !== "") return { status: "too-long" };
  const text = maxBytes === null ? short : withinBytes(short, maxBytes);
  if (!text) return { status: "too-long" };
  const leftOut: LeftOut = {
    isPostShortened: text.post.length < source.post.length,
    comments: source.comments.length - text.comments.length,
    shortenedComments: text.comments.filter(
      (comment, index) => comment.length < (source.comments[index]?.length ?? 0),
    ).length,
    samples: source.samples.length - text.samples.length,
  };
  const isPartial =
    leftOut.isPostShortened || leftOut.comments > 0 || leftOut.shortenedComments > 0;
  return { status: "fits", text, leftOut, isPartial };
}
