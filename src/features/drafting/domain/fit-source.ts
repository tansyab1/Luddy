/** Used on the screen for the notice and in the worker for the request, so both cut alike (R-031). */
import { type Budget, fitText } from "@/shared/lib/text-budget";
import type { PostContext } from "@/shared/messaging/contracts";

type Texts = Readonly<{
  source: PostContext;
  budget: Budget;
  /** The user's writing samples, the most important first. */
  samples?: readonly string[];
  /** A draft that is being adjusted. */
  draft?: string;
}>;

export type SourceFit =
  | Readonly<{
      status: "fits";
      /** What is sent. */
      source: PostContext;
      /** Text of the post or a comment is missing. The user must learn it before sending. */
      isPartial: boolean;
      samplesLeftOut: number;
    }>
  /** The comment that is answered, or the draft, does not fit whole. Nothing may be sent (E14). */
  | Readonly<{ status: "too-long" }>;

export function fitSource({ source, budget, samples = [], draft }: Texts): SourceFit {
  const { text: post, target, comments } = source;
  const texts = comments.map(({ text }) => text);
  const fit = fitText(
    { post, target: target?.text ?? null, comments: texts, samples, draft: draft ?? null },
    budget,
  );
  if (fit.status === "too-long") return fit;
  const { text, leftOut, isPartial } = fit;
  return {
    status: "fits",
    source: {
      ...source,
      text: text.post,
      // The comments that are left out are always the last ones.
      comments: comments
        .slice(0, text.comments.length)
        .map((comment, index) => ({ ...comment, text: text.comments[index] ?? "" })),
      isShortened: source.isShortened || leftOut.isPostShortened,
    },
    isPartial,
    samplesLeftOut: leftOut.samples,
  };
}
