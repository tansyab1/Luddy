import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { iconsOf } from "@/shared/lib/destination-icons";
import {
  type FocusPlan,
  useCancelFocus,
  useFocusPlan,
  useOutcomeFocus,
} from "@/shared/lib/use-focus-plan";
import type { Destination, PublicState } from "@/shared/messaging/contracts";
import { LedgerPlaceholder } from "@/shared/ui/accordion";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import { InlineQuestion } from "@/shared/ui/inline-question";
import { needsTextNote } from "@/shared/ui/source-text";
import { DraftError, isRepeated, type OpenRoute } from "./draft-error";
import { KeptDrafts } from "./kept-drafts";
import { PageNotice, SourceForm } from "./source-form";
import type { DraftWork } from "./use-draft-work";

const STILL_WORKING_AFTER_MS = 10_000;
const DRAFT_ACTION = "[data-action=draft]";
const LABELS = Object.values(drafting.angles);
const ACTION_CLASSES = "w-full @regular:w-auto @regular:self-start";

/** Only while a request runs. */
const Working = ({ planRef, onCancel }: { planRef: FocusPlan; onCancel: () => void }) => {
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

const DraftButton = ({ work, planRef, describedBy, onClick }: ActionProps) => {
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

type StatusProps = Pick<DraftTabProps, "work" | "destination"> & Readonly<{ isDiscarded: boolean }>;

/** What happens or has happened, in words. The first two are visible, the others only announced. */
const StatusWords = ({ work, destination, isDiscarded }: StatusProps) => {
  const { providerLabel: provider, model } = destination;
  const words: Partial<Record<DraftWork["status"], string>> = {
    running: drafting.writing({ provider, model }),
    cancelled: common.cancelled,
    done: drafting.ready,
  };
  const isVisible = work.status === "running" || work.status === "cancelled";
  return (
    <p role="status" className={isVisible ? "text-sm wrap-anywhere" : "sr-only"}>
      {isDiscarded && work.set === null && !isVisible ? drafting.discard.done : words[work.status]}
    </p>
  );
};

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
  const focusLater = (selector: string) => {
    wanted.current = selector;
  };
  return { view, focusOn, focusLater };
}

const EditsQuestion = ({ work, onKept }: { work: DraftWork; onKept: () => void }) => {
  const keep = () => {
    work.question.keep();
    onKept();
  };
  return (
    <InlineQuestion
      question={drafting.replaceEdits}
      keep={{ label: drafting.buttons.keepEditing, onChoose: keep }}
      proceed={{ label: drafting.buttons.replaceEdits, onChoose: work.question.replace }}
      onEscape={keep}
    />
  );
};

type DraftTabProps = Readonly<{
  work: DraftWork;
  destination: Destination;
  /** The page beside the panel, as far as Luddy knows it. */
  page: PublicState["page"];
  /** Opens the page of the app page that can put something right. */
  onOpenApp: (route: OpenRoute) => void;
}>;

const lineOf = ({ draftText, icon }: Destination) =>
  ({ text: draftText, icons: iconsOf(icon) }) as const;

/** What follows from one press of a button that sends. The question takes the focus by itself. */
function useStart(work: DraftWork, planRef: FocusPlan) {
  const { view, focusOn, focusLater } = useFocusOn();
  const opener = useRef("new");
  const start = (from: "draft" | "new" | "retry") => {
    opener.current = from;
    const outcome = work.start();
    if (outcome === "sent") planRef.current = "cancel";
    if (outcome === "missing") focusLater("textarea[aria-invalid=true]");
  };
  const question = work.question.isAsking && (
    <EditsQuestion work={work} onKept={() => focusLater(`[data-action=${opener.current}]`)} />
  );
  return { view, focusOn, focusLater, start, question };
}

type SendingProps = Pick<DraftTabProps, "work" | "destination" | "onOpenApp"> &
  Readonly<{
    planRef: FocusPlan;
    describedBy: string;
    question: ReactNode;
    start: ReturnType<typeof useStart>["start"];
    focusOn: (selector: string) => void;
    focusLater: (selector: string) => void;
  }>;

/** The button that sends, or what became of it: Cancel, or an error with the way on. */
const Sending = (props: SendingProps) => {
  const { work, destination, planRef, describedBy, start } = props;
  const { status, error, text, adjusting, isOff } = work;
  if (status === "running") return <Working planRef={planRef} onCancel={work.cancel} />;
  /** The error is solved, so its message goes away and the focus with it. */
  const goOn = () => {
    work.dismissError();
    // It may stand there already. If not, it comes with the next render.
    props.focusOn(DRAFT_ACTION);
    props.focusLater(DRAFT_ACTION);
  };
  const hasRepeat = error !== null && isRepeated(error, destination);
  return (
    <>
      {error && (
        <DraftError
          {...{ error, destination, planRef, describedBy }}
          isBlocked={isOff || adjusting.isBusy}
          onTryAgain={() => start("retry")}
          onEditText={() => props.focusOn("textarea")}
          onAllowed={goOn}
          onOpenApp={props.onOpenApp}
        />
      )}
      {!text.isFolded && !hasRepeat && (
        <DraftButton {...{ work, planRef, describedBy }} onClick={() => start("draft")} />
      )}
      {!text.isFolded && props.question}
    </>
  );
};

/** SP1: a text, three drafts of a comment or reply, edit, copy. */
export function DraftTab({ work, destination, page, onOpenApp }: DraftTabProps) {
  const { text, status, set, isOff } = work;
  const id = useId();
  const [lineId, noteId, pageId] = [`${id}-line`, `${id}-note`, `${id}-page`];
  const linked = [lineId, needsTextNote(text) && noteId, isOff && pageId];
  const describedBy = linked.filter(Boolean).join(" ");
  const planRef = useFocusPlan();
  const { view, ...ways } = useStart(work, planRef);
  const [isDiscarded, setDiscarded] = useState(false);
  const leaveDrafts = () => {
    setDiscarded(true);
    ways.focusLater("textarea");
  };
  return (
    <div ref={view} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-balance">{drafting.title}</h2>
      <PageNotice id={pageId} page={page} isSelectionDiscarded={work.isSelectionDiscarded} />
      <SourceForm text={text} fit={work.fit} noteId={noteId} />
      <DestinationLine
        id={lineId}
        line={lineOf(destination)}
        onChange={() => onOpenApp("providers")}
      />
      <StatusWords {...{ work, destination, isDiscarded }} />
      <Sending {...{ work, destination, planRef, describedBy, onOpenApp }} {...ways} />
      {status !== "running" && set && (
        <KeptDrafts
          {...{ work, destination, lineId, planRef, onOpenApp }}
          question={ways.question}
          hasNewDrafts={text.isFolded}
          onNewDrafts={() => ways.start("new")}
          onDiscarded={leaveDrafts}
        />
      )}
    </div>
  );
}
