/** The parts of drafting that the side panel and the card in LinkedIn's page share. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { findings } from "@/shared/i18n/en/findings";
import { iconsOf } from "@/shared/lib/destination-icons";
import { type FocusPlan, useCancelFocus, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import type { Destination } from "@/shared/messaging/contracts";
import { LedgerPlaceholder } from "@/shared/ui/accordion";
import { Button } from "@/shared/ui/button";
import { InlineQuestion } from "@/shared/ui/inline-question";
import type { DraftWork, StartOutcome } from "./use-draft-work";

const STILL_WORKING_AFTER_MS = 10_000;
export const DRAFT_ACTION = "[data-action=draft]";
const LABELS = Object.values(drafting.angles);
/** For a button that has a line of its own. */
export const ACTION_CLASSES = "w-full @regular:w-auto @regular:self-start";

/** Only while a request runs. */
export const Working = ({ planRef, onCancel }: { planRef: FocusPlan; onCancel: () => void }) => {
  const cancel = useCancelFocus(planRef);
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), STILL_WORKING_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {isSlow && common.stillWorking}
      </p>
      <Button ref={cancel} variant="outline" className={ACTION_CLASSES} onClick={onCancel}>
        {common.buttons.cancel}
      </Button>
      <LedgerPlaceholder labels={LABELS} />
    </>
  );
};

type ActionProps = Readonly<{
  work: DraftWork;
  planRef: FocusPlan;
  describedBy: string;
  onClick: () => void;
}>;

export const DraftButton = ({ work, planRef, describedBy, onClick }: ActionProps) => {
  const button = useOutcomeFocus<HTMLButtonElement>(planRef);
  const { draftComments, draftReplies } = drafting.buttons;
  return (
    <Button
      ref={button}
      data-action="draft"
      size="lg"
      className={ACTION_CLASSES}
      disabled={work.isOff || work.adjusting.isBusy}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {work.text.fields.task === "reply" ? draftReplies : draftComments}
    </Button>
  );
};

type StatusProps = Readonly<{ work: DraftWork; destination: Destination; isDiscarded?: boolean }>;

/** What happens or has happened, in words. The first two are visible, the others only announced. */
export const StatusWords = ({ work, destination, isDiscarded = false }: StatusProps) => {
  const { providerLabel: provider, model } = destination;
  const leftOut = work.set?.linksLeftOut ?? 0;
  // As the set came. A draft that is changed later has its own announcement.
  const [arrived, setArrived] = useState(work.set);
  if (arrived?.setId !== work.set?.setId) setArrived(work.set);
  const quoting = arrived?.drafts.filter(({ quotesSample }) => quotesSample) ?? [];
  const ready = [
    drafting.ready,
    ...(leftOut > 0 ? [findings.linksLeftOut({ count: leftOut })] : []),
    ...quoting.map(({ angle }) => `${drafting.angles[angle]}: ${drafting.quotesSample}`),
  ].join(" ");
  const words: Partial<Record<DraftWork["status"], string>> = {
    running: drafting.writing({ provider, model }),
    cancelled: common.cancelled,
    done: ready,
  };
  const isVisible = work.status === "running" || work.status === "cancelled";
  return (
    <p role="status" className={isVisible ? "text-sm wrap-anywhere" : "sr-only"}>
      {isDiscarded && work.set === null && !isVisible ? drafting.discard.done : words[work.status]}
    </p>
  );
};

const MISSING_FIELD = "textarea[aria-invalid=true]";

/** Moves the focus to a part of this view, now or after the next render. */
function useFocusOn() {
  const view = useRef<HTMLDivElement>(null);
  const wanted = useRef<string | null>(null);
  const focusOn = (selector: string) => view.current?.querySelector<HTMLElement>(selector)?.focus();
  // With the change itself, not some time after it: until then the focus would be nowhere.
  useLayoutEffect(() => {
    if (wanted.current !== null) focusOn(wanted.current);
    wanted.current = null;
  });
  // Research has sent the user here, and its own button is gone.
  useLayoutEffect(() => {
    if (document.activeElement === document.body) focusOn(MISSING_FIELD);
  }, []);
  const focusLater = (selector: string) => {
    wanted.current = selector;
  };
  return { view, focusOn, focusLater };
}

type EditsQuestionProps = Readonly<{ work: DraftWork; onKept: () => void; onReplace: () => void }>;

const EditsQuestion = ({ work, onKept, onReplace }: EditsQuestionProps) => {
  const keep = () => {
    work.question.keep();
    onKept();
  };
  return (
    <InlineQuestion
      question={drafting.replaceEdits}
      keep={{ label: drafting.buttons.keepEditing, onChoose: keep }}
      proceed={{ label: drafting.buttons.replaceEdits, onChoose: onReplace }}
      onEscape={keep}
    />
  );
};

export const lineOf = ({ draftText, icon }: Destination) =>
  ({ text: draftText, icons: iconsOf(icon) }) as const;

/** What follows from one press of a button that sends. The question takes the focus by itself. */
export function useStart(work: DraftWork, planRef: FocusPlan) {
  const { view, focusOn, focusLater } = useFocusOn();
  const opener = useRef("new");
  const moveFocus = (outcome: StartOutcome) => {
    if (outcome === "sent") planRef.current = "cancel";
    if (outcome === "missing") focusLater(MISSING_FIELD);
  };
  const start = (from: "draft" | "new" | "retry") => {
    opener.current = from;
    moveFocus(from === "retry" ? work.retry() : work.start());
  };
  const question = work.question.isAsking && (
    <EditsQuestion
      work={work}
      onKept={() => focusLater(`[data-action=${opener.current}], ${DRAFT_ACTION}`)}
      onReplace={() => moveFocus(work.question.replace())}
    />
  );
  return { view, focusOn, focusLater, start, question };
}
