/**
 * Findings that the user has chosen for drafts (FR-27, architecture §7.1). A screen only names them:
 * the worker looks up what they say, here for the intent and once more for the request.
 */
import type { RequestFrom, Workspace } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { SessionStore } from "@/shared/storage/session-store";
import { type FindingClaim, hasSource } from "../domain/finding";

type Wanted = Omit<RequestFrom<"panel", "panel.draft-from-findings">, "v" | "type">;

export const refusedFindings = () => new AppFailure({ code: "policy", reason: "invalid_request" });

/** In the order of the choice. Refuses if one of them is unknown or has no source. */
export function chosenClaims(
  workspace: Workspace | null,
  { researchId, claimIds }: Pick<Wanted, "researchId" | "claimIds">,
): readonly FindingClaim[] {
  const research = workspace?.research;
  if (research?.mode !== "search" || research.researchId !== researchId) throw refusedFindings();
  return claimIds.map((claimId) => {
    const claim = research.claims.find((one) => one.claimId === claimId);
    if (!claim || !hasSource(claim)) throw refusedFindings();
    return claim;
  });
}

export const createFindingsIntent =
  (session: Pick<SessionStore, "readWorkspace" | "putIntent">) =>
  async ({ tabId, researchId, claimIds, includeLinks }: Wanted): Promise<string> => {
    const stored = await session.readWorkspace(tabId);
    chosenClaims(stored.status === "ok" ? stored.value : null, { researchId, claimIds });
    const intentId = crypto.randomUUID();
    await session.putIntent(tabId, { intentId, researchId, claimIds, includeLinks });
    return intentId;
  };
