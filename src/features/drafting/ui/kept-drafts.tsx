import { type ReactNode, useId, useRef, useState } from "react";
import { drafting } from "@/shared/i18n/en/drafting";
import { findings } from "@/shared/i18n/en/findings";
import { excerptOf } from "@/shared/lib/excerpt";
import { type FocusPlan, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import { ask } from "@/shared/messaging/client";
import type { Destination } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { Button } from "@/shared/ui/button";
import { type DraftAdjusting, DraftLedger } from "@/shared/ui/draft-ledger";
import { useDraftRow } from "@/shared/ui/draft-row";
import { FieldError } from "@/shared/ui/field";
import { InlineQuestion } from "@/shared/ui/inline-question";
import { DraftError, type OpenRoute } from "./draft-error";
import type { DraftWork } from "./use-draft-work";

/** Deletes the drafts after a question, because nothing brings them back. */
function useDiscard({ tabId, drafts, onStored }: DraftWork, onDiscarded: () => void) {
  const button = useRef<HTMLButtonElement>(null);
  const [isAsking, setAsking] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const keep = () => {
    setAsking(false);
    setFailed(false);
    button.current?.focus();
  };
  const failedId = `discard-failed-${tabId}`;
  const discard = async () => {
    if (tabId === null) return;
    const { ok } = await ask("workspace.discard", { tabId });
    if (!ok) return setFailed(true);
    drafts.clear();
    onDiscarded();
    onStored();
  };
  const question = isAsking && (
    <>
      <InlineQuestion
        question={drafting.discard.question}
        keep={{ label: drafting.buttons.keepDrafts, onChoose: keep }}
        proceed={{ label: drafting.buttons.discardDrafts, onChoose: () => void discard() }}
        onEscape={keep}
      />
      {hasFailed && (
        <FieldError id={failedId} isAlert>
          {drafting.discard.failed}
        </FieldError>
      )}
    </>
  );
  return { button, question, start: () => setAsking(true) };
}

type KeptDraftsProps = Readonly<{
  work: DraftWork;
  destination: Destination;
  /** The line that says where text goes. */
  lineId: string;
  planRef: FocusPlan;
  /** The text above is not open, so this is the place for "New drafts". */
  hasNewDrafts: boolean;
  /** The question about edits, if it belongs here. */
  question: ReactNode;
  onNewDrafts: () => void;
  onDiscarded: () => void;
  onOpenApp: (route: OpenRoute) => void;
}>;

type AdjustErrorProps = Pick<KeptDraftsProps, "work" | "destination" | "lineId" | "onOpenApp"> &
  Readonly<{ error: AppError }>;

/** Why one draft was not changed. The draft itself is as it was. */
const AdjustError = ({ work, destination, lineId, onOpenApp, error }: AdjustErrorProps) => {
  const { planRef, focusOnDraft } = useDraftRow();
  const { last, change } = work.adjusting;
  const tryAgain = () => {
    if (!last) return;
    planRef.current = "cancel";
    change(last.draftId, last.change);
  };
  return (
    <DraftError
      {...{ error, destination, planRef, onOpenApp }}
      isForDraft
      isBlocked={work.isOff}
      describedBy={lineId}
      onTryAgain={tryAgain}
      onEditText={focusOnDraft}
      onAllowed={focusOnDraft}
    />
  );
};

/** What the ledger needs to change one draft, with the messages of this panel. */
function adjustingOf({ work, destination, lineId, onOpenApp }: KeptDraftsProps): DraftAdjusting {
  const { drafts, adjusting, isOff } = work;
  const { last, isBusy, isCancelled, error, change, cancel } = adjusting;
  return {
    last: last && { draftId: last.draftId, kind: last.change.kind },
    isBlocked: isOff,
    describedBy: lineId,
    adjusted: drafts.adjusted,
    undo: drafts.undo,
    notice: error && <AdjustError {...{ work, destination, lineId, onOpenApp, error }} />,
    ...{ isBusy, isCancelled, change, cancel },
  };
}

/** What concerns all three drafts. */
const Footer = (props: KeptDraftsProps) => {
  const { work, lineId, hasNewDrafts, onNewDrafts, onDiscarded } = props;
  const { button, question, start } = useDiscard(work, onDiscarded);
  const { isBusy } = work.adjusting;
  return (
    <>
      <div className="-ml-3 flex flex-wrap gap-x-1">
        {hasNewDrafts && (
          <Button
            variant="ghost"
            data-action="new"
            disabled={work.isOff || isBusy}
            aria-describedby={lineId}
            onClick={onNewDrafts}
          >
            {drafting.buttons.newDrafts}
          </Button>
        )}
        <Button ref={button} variant="ghost" disabled={isBusy} onClick={start}>
          {drafting.buttons.discard}
        </Button>
      </div>
      {hasNewDrafts && props.question}
      {question}
    </>
  );
};

/** The drafts of this browser tab, below the text that they came from (AC-033a). */
export function KeptDrafts(props: KeptDraftsProps) {
  const heading = useOutcomeFocus<HTMLHeadingElement>(props.planRef);
  const id = useId();
  const { set, drafts } = props.work;
  if (!set) return null;
  const { setId, source, linksLeftOut } = set;
  return (
    <section aria-labelledby={id} className="mt-2 flex flex-col gap-3">
      <h2
        ref={heading}
        id={id}
        tabIndex={-1}
        dir="auto"
        className="text-lg font-semibold wrap-anywhere outline-none"
      >
        {drafting.draftsFor({ excerpt: excerptOf(source.target?.text ?? source.text) })}
      </h2>
      {linksLeftOut > 0 && (
        <p className="text-sm text-muted-foreground">
          {findings.linksLeftOut({ count: linksLeftOut })}
        </p>
      )}
      <DraftLedger
        key={setId}
        surface="panel"
        drafts={set.drafts}
        unsaved={drafts.unsaved}
        adjusting={adjustingOf(props)}
        onEdit={drafts.edit}
        onCopied={() => drafts.reportUse("copy")}
        footer={<Footer {...props} />}
      />
    </section>
  );
}
