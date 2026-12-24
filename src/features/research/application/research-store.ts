/** The result of research beside the drafts of the same browser tab. */
import type {
  CheckedClaim,
  PostContext,
  ResearchResult,
  Workspace,
} from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import { isSameText } from "@/shared/messaging/same-text";
import type { SessionStore } from "@/shared/storage/session-store";

export type ResearchSession = Pick<
  SessionStore,
  "readWorkspace" | "saveWorkspace" | "updateWorkspace" | "readIncoming" | "dropIncoming"
>;

type Usage = ResearchResult["usage"];

const isEdited = ({ draftSet }: Workspace) =>
  draftSet?.drafts.some(({ text, editedText }) => (editedText ?? text) !== text) ?? false;

export async function readWorkspace(
  session: ResearchSession,
  tabId: number,
): Promise<Workspace | null> {
  const stored = await session.readWorkspace(tabId);
  return stored.status === "ok" ? stored.value : null;
}

/**
 * What the tab has for this text already. A tab works on one text at a time, so work on another one
 * goes; but words that the user has written are never thrown away without a question (AC-006c).
 * `replaces`: the set of drafts that the user has given up.
 */
export function workspaceFor(
  workspace: Workspace | null,
  { source, replaces }: Readonly<{ source: PostContext; replaces?: string | undefined }>,
): Workspace | null {
  if (!workspace || isSameText(workspace.source, source)) return workspace;
  if (isEdited(workspace) && workspace.draftSet?.setId !== replaces)
    throw new AppFailure({ code: "E9", reason: "edited_drafts" });
  return null;
}

export async function saveResearch(
  session: ResearchSession,
  tabId: number,
  {
    source,
    research,
    replaces,
  }: Readonly<{ source: PostContext; research: ResearchResult; replaces?: string | undefined }>,
): Promise<void> {
  const task = source.target ? "reply" : "comment";
  // Looked at again, because the drafts may have been edited while the job ran.
  await session.saveWorkspace(tabId, (current) => {
    const kept = workspaceFor(current, { source, replaces }) ?? { task, source, draftSet: null };
    // Without `researchSource`: the new result is about the text of the tab.
    return { task: kept.task, source: kept.source, draftSet: kept.draftSet, research };
  });
}

/** The claim or its result has gone, or it has been checked already. */
export const unknownClaim = () => new AppFailure({ code: "E9", reason: "unknown_claim" });

type SearchResult = Extract<ResearchResult, { mode: "search" }>;

function searchResultIn(workspace: Workspace | null, researchId: string): SearchResult | null {
  const research = workspace?.research;
  return research?.mode === "search" && research.researchId === researchId ? research : null;
}

export function waitingClaim(
  workspace: Workspace | null,
  { researchId, claimId }: Readonly<{ researchId: string; claimId: string }>,
) {
  const claim = searchResultIn(workspace, researchId)?.claims.find(
    (one) => one.claimId === claimId,
  );
  return claim?.status === "not-checked" ? claim : null;
}

/** Puts the result of one claim in its place. Null if the claim no longer waits there. */
export function withCheckedClaim(
  workspace: Workspace,
  { researchId, claim, usage }: Readonly<{ researchId: string; claim: CheckedClaim; usage: Usage }>,
): Workspace | null {
  const research = searchResultIn(workspace, researchId);
  const { claimId } = claim;
  if (!research || !waitingClaim(workspace, { researchId, claimId })) return null;
  const { aiRequests, searches } = research.usage;
  const sum = searches === null || usage.searches === null ? null : searches + usage.searches;
  return {
    ...workspace,
    research: {
      ...research,
      claims: research.claims.map((one) => (one.claimId === claimId ? claim : one)),
      usage: { aiRequests: aiRequests + usage.aiRequests, searches: sum },
    },
  };
}
