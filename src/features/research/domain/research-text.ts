/** Which text is researched, and how much of it fits (R-031). */
import { draftBudget } from "@/features/drafting/domain/draft-budget";
import { fitSource } from "@/features/drafting/domain/fit-source";
import type { Budget } from "@/shared/lib/text-budget";
import type { PostContext } from "@/shared/messaging/contracts";

export type ResearchText = Readonly<{
  source: PostContext;
  /** A part is left out. The user must have learnt it before anything is sent. */
  isPartial: boolean;
}>;

/**
 * The post alone, or the comment if the post is not visible. The limit is the one of drafting, so
 * that the notice on the screen and the worker say the same. Null: nothing can be sent.
 */
export const fitResearchText = (
  source: PostContext,
  contextTokens: number | null,
): ResearchText | null => fitResearchWithin(source, draftBudget(contextTokens));

/** The same for a screen, which knows the budget and not the size of the model's context. */
export function fitResearchWithin(source: PostContext, budget: Budget): ResearchText | null {
  const text = source.text || (source.target?.text ?? "");
  const alone = { ...source, text, target: null, comments: [] };
  const fit = text && fitSource({ source: alone, budget });
  if (!fit || fit.status === "too-long") return null;
  return { source: fit.source, isPartial: fit.isPartial };
}
