import { useId } from "react";
import { DraftError } from "@/features/drafting/ui/draft-error";
import { common } from "@/shared/i18n/en/common";
import { research as text } from "@/shared/i18n/en/research";
import { type FocusPlan, useCancelFocus, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import type { Destination } from "@/shared/messaging/contracts";
import { Button } from "@/shared/ui/button";
import { CopyQuery } from "./copy-query";
import { serviceInUse } from "./service-in-use";
import { stepOf } from "./steps";
import type { ResearchWork } from "./use-research-work";
import type { ShownClaim } from "./verdict-entry";

type CheckButtonProps = Readonly<{
  planRef: FocusPlan;
  isBlocked: boolean;
  describedBy: string;
  onClick: () => void;
}>;

const CheckButton = ({ planRef, isBlocked, describedBy, onClick }: CheckButtonProps) => {
  const button = useOutcomeFocus<HTMLButtonElement>(planRef);
  return (
    <Button
      ref={button}
      size="sm"
      variant="outline"
      className="self-start"
      disabled={isBlocked}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {text.buttons.checkClaim}
    </Button>
  );
};

const Checking = ({ work, planRef }: Pick<ClaimCheckProps, "work" | "planRef">) => {
  const cancel = useCancelFocus(planRef);
  const { state } = work.one;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm">{stepOf(state) ?? text.steps.searching}</p>
      <Button ref={cancel} size="sm" variant="outline" onClick={work.one.cancel}>
        {common.buttons.cancel}
      </Button>
    </div>
  );
};

type ClaimCheckProps = Readonly<{
  claim: Extract<ShownClaim, { status: "not-checked" }>;
  researchId: string;
  work: ResearchWork;
  destination: Destination;
  lineId: string;
  planRef: FocusPlan;
  onOpenApp: (route: "providers" | "consent" | "search") => void;
}>;

/** One claim that the job did not reach: check it alone, or search without Luddy (RS-10). */
export function ClaimCheck(props: ClaimCheckProps) {
  const { claim, researchId, work, destination, lineId, planRef, onOpenApp } = props;
  const errorId = useId();
  const { claimId, query } = claim;
  if (work.search.source === "none")
    return <CopyQuery label={text.suggestedSearch} query={query} />;
  const isOwn = work.one.claimId === claimId;
  const { state } = work.one;
  if (isOwn && state.status === "running") return <Checking work={work} planRef={planRef} />;
  const start = () => {
    if (work.one.start(researchId, claimId) === "sent") planRef.current = "cancel";
  };
  const error = isOwn && state.status === "error" ? state.error : null;
  // The notice about the search stands at the top in place of this error.
  const isNotice = error?.code === "policy" && error.reason === "notice_needed";
  return (
    <div id={errorId} className="flex flex-col gap-3">
      {isOwn && state.status === "cancelled" && (
        <p role="status" className="text-sm">
          {common.cancelled}
        </p>
      )}
      {error && !isNotice && (
        <DraftError
          {...{ error, destination, planRef, onOpenApp }}
          service={serviceInUse(work.search)}
          describedBy={lineId}
          isBlocked={work.isOff}
          onTryAgain={start}
          onEditText={work.unfold}
          onAllowed={start}
        />
      )}
      <CheckButton
        planRef={planRef}
        isBlocked={work.isOff || state.status === "running"}
        describedBy={lineId}
        onClick={start}
      />
    </div>
  );
}
