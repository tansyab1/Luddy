import type { PostContext, Workspace } from "./contracts";

/**
 * Whether two readings are about the same words. A reply is about its comment too: when the post is
 * not visible, its text is empty for every comment.
 */
export const isSameText = (one: PostContext, other: PostContext): boolean =>
  one.text === other.text && one.target?.text === other.target?.text;

/** What the stored research is about. It must never be shown as the research of another text. */
export const textOfResearch = ({ source, researchSource }: Workspace): PostContext =>
  researchSource ?? source;
