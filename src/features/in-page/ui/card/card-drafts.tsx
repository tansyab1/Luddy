import { type ReactNode, useLayoutEffect, useMemo } from "react";
import type { DraftWork } from "@/features/drafting/ui/use-draft-work";
import { drafting } from "@/shared/i18n/en/drafting";
import { inPage } from "@/shared/i18n/en/in-page";
import type { FocusPlan } from "@/shared/lib/use-focus-plan";
import type { Destination } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { Button } from "@/shared/ui/button";
import { DraftLedger } from "@/shared/ui/draft-ledger";
import { useDraftRow } from "@/shared/ui/draft-row";
import { CardError } from "./card-error";
import type { CardPage } from "./card-page";
import { insertionInto } from "./use-insertion";
import type { WaysOut } from "./use-ways-out";

type CardDraftsProps = Readonly<{
  work: DraftWork;
  page: CardPage;
  destination: Destination;
  lineId: string;
  planRef: FocusPlan;
  ways: WaysOut;
  /** The question about edits. */
  question: ReactNode;
  onNewDrafts: () => void;
  onInserted: () => void;
}>;

/** Why one draft was not changed. The draft itself is as it was. */
const AdjustError = ({ error, ...props }: CardDraftsProps & Readonly<{ error: AppError }>) => {
  const { work, page, lineId } = props;
  const { planRef, focusOnDraft } = useDraftRow();
  const { last, change } = work.adjusting;
  const tryAgain = () => {
    if (!last) return;
    planRef.current = "cancel";
    change(last.draftId, last.change);
  };
  return (
    <CardError
      {...{ error, planRef, destination: props.destination, ways: props.ways }}
      isForDraft
      source={work.set?.source ?? work.text.source}
      isBlocked={work.isOff}
      describedBy={lineId}
      onTryAgain={tryAgain}
      onEditDraft={focusOnDraft}
      onClose={page.close}
    />
  );
};

type NewDraftsProps = Pick<CardDraftsProps, "lineId" | "question" | "onNewDrafts"> &
  Readonly<{ isBlocked: boolean }>;

const NewDrafts = ({ lineId, question, onNewDrafts, isBlocked }: NewDraftsProps) => (
  <>
    <Button
      variant="ghost"
      data-action="new"
      className="-ml-3 self-start"
      disabled={isBlocked}
      aria-describedby={lineId}
      onClick={onNewDrafts}
    >
      {drafting.buttons.newDrafts}
    </Button>
    {question}
  </>
);

/** Three drafts for this post, directly below the line that says where text goes. */
export function CardDrafts(props: CardDraftsProps) {
  const { work, page, lineId, planRef } = props;
  const { set, drafts, adjusting, isOff } = work;
  useLayoutEffect(() => {
    if (planRef.current === "outcome") page.focusTitle();
    planRef.current = null;
  }, [planRef, page]);
  const { onInserted } = props;
  const useInsertion = useMemo(() => insertionInto(page, onInserted), [page, onInserted]);
  if (!set) return null;
  const { last, isBusy, isCancelled, error, change, cancel } = adjusting;
  // The user has said which comment is answered, so no box on the page is known to belong to it.
  const mayInsert = set.source.origin !== "selection";
  const ledger = (
    <DraftLedger
      key={set.setId}
      surface="page"
      drafts={set.drafts}
      unsaved={drafts.unsaved}
      adjusting={{
        last: last && { draftId: last.draftId, kind: last.change.kind },
        isBlocked: isOff,
        describedBy: lineId,
        adjusted: drafts.adjusted,
        undo: drafts.undo,
        notice: error && <AdjustError {...props} error={error} />,
        ...{ isBusy, isCancelled, change, cancel },
      }}
      onEdit={drafts.edit}
      onCopied={() => drafts.reportUse("copy")}
      {...(mayInsert && { useInsertion })}
      footer={<NewDrafts {...props} isBlocked={isOff || isBusy} />}
    />
  );
  return (
    <>
      {!mayInsert && <p className="text-sm">{inPage.card.target.copyOnly}</p>}
      {ledger}
    </>
  );
}
