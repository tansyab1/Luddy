/** From chosen claims to the draft work of the same tab (FR-27). */
import { budgetBeside } from "@/features/drafting/domain/findings";
import { fitSource } from "@/features/drafting/domain/fit-source";
import { withinContract } from "@/features/drafting/ui/source-fields";
import type { DraftWork, StartOutcome } from "@/features/drafting/ui/use-draft-work";
import type { Budget } from "@/shared/lib/text-budget";
import { ask } from "@/shared/messaging/client";
import type { FindingClaim } from "../domain/finding";

type Options = Readonly<{
  tabId: number;
  budget: Budget;
  isOff: boolean;
  jobs: Readonly<{ isChecking: boolean }>;
  draftWork: Pick<DraftWork, "text" | "start" | "status" | "adjusting">;
}>;
type Choice = Readonly<{
  researchId: string;
  claims: readonly FindingClaim[];
  includeLinks: boolean;
}>;

export function drafterFor({ tabId, budget, isOff, jobs, draftWork }: Options) {
  /** Whether a part of the text has no room beside these claims. The worker decides alike. */
  const isPartialWith = (claims: readonly FindingClaim[]): boolean => {
    const source = withinContract(draftWork.text.source);
    const fit = fitSource({ source, budget: budgetBeside(claims, budget) });
    return fit.status === "fits" && fit.isPartial;
  };
  return {
    isPartialWith,
    isBlocked:
      isOff || jobs.isChecking || draftWork.status === "running" || draftWork.adjusting.isBusy,
    /** The worker gets the names of the claims only, and looks up what they say (SR-29). */
    start: ({ researchId, claims, includeLinks }: Choice): StartOutcome => {
      const claimIds = claims.map(({ claimId }) => claimId);
      return draftWork.start({
        isPartKnown: isPartialWith(claims),
        createIntent: () =>
          ask("panel.draft-from-findings", { tabId, researchId, claimIds, includeLinks }),
      });
    },
  };
}

export type Drafter = ReturnType<typeof drafterFor>;
