/** What stands on the screen as the result, from the store and from the jobs of this screen. */
import type {
  CheckedClaim,
  JobResult,
  PostContext,
  ResearchResult,
  Workspace,
} from "@/shared/messaging/contracts";
import { textOfResearch } from "@/shared/messaging/same-text";
import type { JobFindings, JobState } from "@/shared/messaging/use-job";

export type ShownResult = Readonly<{ source: PostContext; research: ResearchResult }>;
type Checked = Extract<JobResult, { kind: "check-claim" }>;

/** The text that is researched: the post, or the comment if the post is not visible. */
export const researchedText = ({ text, target }: PostContext): string =>
  text || (target?.text ?? "");

const storedResult = (workspace: Workspace | null): ShownResult | null =>
  workspace?.research ? { source: textOfResearch(workspace), research: workspace.research } : null;

export const newResult = (job: JobState, source: PostContext | null): ShownResult | null =>
  source && job.status === "done" && job.result.kind === "research"
    ? { source, research: job.result.research }
    : null;

/** The claim that was checked by itself, until the store has it too. */
export function withChecked(shown: ShownResult, job: JobState): ShownResult {
  const checked: Checked | null =
    job.status === "done" && job.result.kind === "check-claim" ? job.result : null;
  const { research } = shown;
  if (!checked || research.mode !== "search" || research.researchId !== checked.researchId) {
    return shown;
  }
  const { claim, usage } = checked;
  const isWaiting = ({ claimId, status }: CheckedClaim) =>
    claimId === claim.claimId && status === "not-checked";
  if (!research.claims.some(isWaiting)) return shown;
  const [before, more] = [research.usage.searches, usage.searches];
  return {
    ...shown,
    research: {
      ...research,
      claims: research.claims.map((one) => (isWaiting(one) ? claim : one)),
      usage: {
        aiRequests: research.usage.aiRequests + usage.aiRequests,
        searches: before === null || more === null ? null : before + more,
      },
    },
  };
}

/**
 * The newer one of the last job and the store. `seen` is what the store had when the job began.
 * `hasArrived`: the store has had this result already, so whatever it has now is newer.
 */
export function shownResult(
  workspace: Workspace | null,
  fromJob: ShownResult | null,
  { seen, hasArrived }: Readonly<{ seen: Workspace | null; hasArrived: boolean }>,
): ShownResult | null {
  const stored = storedResult(workspace);
  if (!fromJob || hasArrived) return stored;
  const id = stored?.research.researchId;
  const isNews = id !== seen?.research?.researchId || workspace?.source.text !== seen?.source.text;
  return isNews ? stored : fromJob;
}

/** Finished claims arrive in any order. Their words are from the text, so their place in it counts. */
export function inTextOrder(claims: JobFindings["claims"], source: PostContext) {
  const text = researchedText(source);
  const placeOf = (claim: string) => {
    const place = text.indexOf(claim);
    return place === -1 ? text.length : place;
  };
  return [...claims].sort((one, other) => placeOf(one.text) - placeOf(other.text));
}
