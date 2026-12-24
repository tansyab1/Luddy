import type { PostContext } from "./contracts";

/**
 * Whether two readings are about the same words. A reply is about its comment too: when the post is
 * not visible, its text is empty for every comment.
 */
export const isSameText = (one: PostContext, other: PostContext): boolean =>
  one.text === other.text && one.target?.text === other.target?.text;
