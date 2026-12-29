import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { DraftError, isRepeated } from "@/features/drafting/ui/draft-error";
import type { StartOutcome } from "@/features/drafting/ui/use-draft-work";
import { NewText, PageNotice } from "@/features/drafting/ui/source-form";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { inPage } from "@/shared/i18n/en/in-page";
import { research as text } from "@/shared/i18n/en/research";
import { iconsOf } from "@/shared/lib/destination-icons";
import { excerptOf } from "@/shared/lib/excerpt";
import {
  type FocusPlan,
  useCancelFocus,
  useFocusPlan,
  useOutcomeFocus,
} from "@/shared/lib/use-focus-plan";
import type { Destination, PublicState } from "@/shared/messaging/contracts";
import { LedgerPlaceholder } from "@/shared/ui/accordion";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import { InlineQuestion } from "@/shared/ui/inline-question";
import { Skeleton } from "@/shared/ui/skeleton";
import { needsTextNote, SourceText } from "@/shared/ui/source-text";
import { ClaimCheck } from "./claim-check";
import { useFindingsPicker } from "./findings-picker";
import { researchedText } from "./findings";
import { outcomeOf, ResearchResults, StoppedResults } from "./research-results";
import { serviceInUse } from "./service-in-use";
import { spokenStepOf, stepOf } from "./steps";
import type { ResearchWork } from "./use-research-work";

const STILL_WORKING_AFTER_MS = 10_000;
const START = "[data-action=research]";
const ACTION_CLASSES = "w-full @regular:w-auto @regular:self-start";

type Search = PublicState["search"];

const costOf = ({ source }: Search): string =>
  source === "none" ? text.cost.none : source === "native" ? text.cost.native : text.cost.service;

/** The line for research. A model on this device can still have its queries searched elsewhere. */
function lineOf({ researchText, icon }: Destination, { source }: Search) {
  const icons = iconsOf(icon);
  const isBoth = source !== "none" && icons[0] === "device";
  return { text: researchText, icons: isBoth ? (["device", "cloud"] as const) : icons };
}

/** What a screen reader hears: each step once, then the count in words. */
function announcementOf({ job, one, shown, isRunning }: ResearchWork): string | null {
  if (isRunning) return spokenStepOf(job) ?? text.steps.reading;
  if (one.state.status === "running") return spokenStepOf(one.state) ?? text.steps.searching;
  return shown && (job.status === "done" || one.state.status === "done")
    ? outcomeOf(shown.research)
    : null;
}

const Announcement = ({ work }: { work: ResearchWork }) => (
  <p role="status" data-testid="research-status" className="sr-only">
    {announcementOf(work)}
  </p>
);

/** Only while a request runs. */
const Working = ({ work, planRef }: { work: ResearchWork; planRef: FocusPlan }) => {
  const cancel = useCancelFocus(planRef);
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), STILL_WORKING_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  const count = work.findings.summary?.claimCount ?? 0;
  const labels = Array.from({ length: count }, (_, index) =>
    text.claimToCome({ number: index + 1 }),
  );
  return (
    <>
      <p aria-hidden="true" className="text-sm tabular-nums">
        {stepOf(work.job) ?? text.steps.reading}
      </p>
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {isSlow && common.stillWorking}
      </p>
      <Button ref={cancel} variant="outline" className={ACTION_CLASSES} onClick={work.cancel}>
        {common.buttons.cancel}
      </Button>
      <div aria-hidden="true">
        {count > 0 ? <LedgerPlaceholder labels={labels} /> : <Skeleton lines={4} />}
      </div>
    </>
  );
};

/** Before queries go to a service for the first time (FR-14, RS-17, RS-18). */
const FirstSearchNotice = ({ id, search }: { id: string; search: Search }) => {
  const title = useRef<HTMLSpanElement>(null);
  useEffect(() => title.current?.focus(), []);
  const dataNotice = serviceInUse(search)?.dataNotice;
  return (
    <Alert
      id={id}
      variant="info"
      title={
        <span ref={title} tabIndex={-1} className="outline-none">
          {text.notice.title}
        </span>
      }
    >
      <div className="flex flex-col gap-2">
        <p>{text.notice.text({ service: search.label ?? "" })}</p>
        <p>{costOf(search)}</p>
        {dataNotice && <p>{dataNotice}</p>}
      </div>
    </Alert>
  );
};

type NoticeActionsProps = Readonly<{
  work: ResearchWork;
  question: Extract<ResearchWork["question"], { kind: "notice" }>;
  planRef: FocusPlan;
  describedBy: string;
  onLeft: () => void;
}>;

/** Two choices of the same weight. */
const NoticeActions = (props: NoticeActionsProps) => {
  const { work, question, planRef, describedBy, onLeft } = props;
  const { request } = question;
  const search = async () => {
    if (await work.accept(request)) planRef.current = "cancel";
  };
  const listOnly = () => {
    if (request.kind !== "research") return;
    planRef.current = "cancel";
    work.go({ ...request, mode: "claims-only" });
  };
  const leave = () => {
    work.leave();
    onLeft();
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        className="flex-1"
        isLoading={work.isAccepting}
        aria-describedby={describedBy}
        onClick={() => void search()}
      >
        {text.buttons.searchAndCheck}
      </Button>
      {request.kind === "research" ? (
        <Button
          variant="outline"
          className="flex-1"
          disabled={work.isAccepting}
          aria-describedby={describedBy}
          onClick={listOnly}
        >
          {text.buttons.listOnly}
        </Button>
      ) : (
        <Button variant="outline" className="flex-1" onClick={leave}>
          {common.buttons.cancel}
        </Button>
      )}
    </div>
  );
};

type StartButtonProps = Readonly<{
  isBlocked: boolean;
  planRef: FocusPlan;
  describedBy: string;
  onClick: () => void;
}>;

const StartButton = ({ isBlocked, planRef, describedBy, onClick }: StartButtonProps) => {
  const button = useOutcomeFocus<HTMLButtonElement>(planRef);
  return (
    <Button
      ref={button}
      data-action="research"
      size="lg"
      className={ACTION_CLASSES}
      disabled={isBlocked}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {text.buttons.research}
    </Button>
  );
};

/** Moves the focus to a part of this view with the next render. */
function useFocusLater() {
  const view = useRef<HTMLDivElement>(null);
  const wanted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (wanted.current === null) return;
    view.current?.querySelector<HTMLElement>(wanted.current)?.focus();
    wanted.current = null;
  });
  const focusLater = (selector: string) => {
    wanted.current = selector;
  };
  return { view, focusLater };
}

type ResearchTabProps = Readonly<{
  work: ResearchWork;
  destination: Destination;
  search: Search;
  mode: PublicState["mode"];
  /** The page beside the panel, as far as Luddy knows it. */
  page: PublicState["page"];
  onOpenApp: (route: "providers" | "consent" | "search") => void;
  /** Drafts from findings were asked for. They are made and shown in Draft. */
  onDrafting: (outcome: StartOutcome) => void;
}>;

/** The text, in its field or as an excerpt, and the note about it. Order as in RS-08. */
const Text = ({
  work,
  mode,
  noteId,
}: Pick<ResearchTabProps, "work" | "mode"> & { noteId: string }) => {
  const { name, value, isMissing, origin, isChanged, isShortened, change } = work.text;
  const isPost = name === "post";
  const missing = isPost ? drafting.postTextMissing : text.commentTextMissing;
  const field = {
    ...{ name, value, label: isPost ? drafting.postText : text.commentText },
    ...(isMissing && { error: missing }),
  };
  return (
    <>
      {!work.isFolded && !work.shown && (
        <div>
          <p className="font-medium">{text.empty.title}</p>
          <p>{HAS_IN_PAGE && mode === "in-page" ? inPage.researchEmpty : text.empty.text}</p>
        </div>
      )}
      <SourceText
        {...{ origin, isChanged, isShortened, noteId }}
        isFolded={work.isFolded}
        isTooLong={work.isPartial}
        fields={[field]}
        onFieldChange={(_, next) => change(next)}
        onEdit={work.unfold}
      />
    </>
  );
};

type ActionProps = Pick<ResearchTabProps, "work" | "destination" | "onOpenApp"> &
  Readonly<{
    planRef: FocusPlan;
    describedBy: string;
    noticeId: string;
    start: () => void;
    focusLater: (selector: string) => void;
  }>;

const EditsQuestion = ({ work, planRef, focusLater }: ActionProps) => {
  const keep = () => {
    work.leave();
    focusLater(START);
  };
  const giveUp = () => {
    if (work.giveUpDrafts() === "sent") planRef.current = "cancel";
  };
  return (
    <InlineQuestion
      question={text.replaceDrafts}
      keep={{ label: text.buttons.keepDrafts, onChoose: keep }}
      proceed={{ label: text.buttons.replaceDrafts, onChoose: giveUp }}
      onEscape={keep}
    />
  );
};

/** What can be done now: start, answer a question, cancel, or go on after an error. */
const Action = (props: ActionProps): ReactNode => {
  const { work, destination, planRef, describedBy, start, focusLater } = props;
  const { question, error, isFolded, isRunning } = work;
  if (isRunning) return <Working work={work} planRef={planRef} />;
  if (question?.kind === "notice") {
    return (
      <NoticeActions
        {...{ work, question, planRef }}
        describedBy={`${describedBy} ${props.noticeId}`}
        onLeft={() => focusLater("h3")}
      />
    );
  }
  const editText = () => {
    work.settle();
    work.unfold();
    focusLater("textarea");
  };
  const isStartShown = !isFolded && !(error && isRepeated(error, destination));
  return (
    <>
      {error && (
        <DraftError
          {...{ error, destination, planRef, describedBy }}
          service={serviceInUse(work.search)}
          isBlocked={work.isOff}
          onTryAgain={start}
          onEditText={editText}
          onAllowed={() => {
            work.settle();
            focusLater(START);
          }}
          onOpenApp={props.onOpenApp}
        />
      )}
      {isStartShown && (
        <StartButton
          {...{ planRef, describedBy }}
          isBlocked={work.isOff || work.one.state.status === "running"}
          onClick={start}
        />
      )}
      {question?.kind === "edits" && <EditsQuestion {...props} />}
    </>
  );
};

type ResultsProps = Pick<
  ResearchTabProps,
  "work" | "destination" | "search" | "onOpenApp" | "onDrafting"
> &
  Readonly<{ planRef: FocusPlan; lineId: string; describedBy: string; start: () => void }>;

/** Research the same text once more, with what it costs. */
const Again = ({ work, search, lineId, start }: ResultsProps) => {
  const costId = useId();
  return (
    <>
      <p id={costId} className="text-sm text-muted-foreground">
        {costOf(search)}
      </p>
      <Button
        variant="outline"
        data-action="again"
        disabled={work.isOff || work.one.state.status === "running"}
        aria-describedby={`${lineId} ${costId}`}
        onClick={start}
      >
        {text.buttons.again}
      </Button>
    </>
  );
};

type FinishedProps = ResultsProps & Readonly<{ shown: NonNullable<ResearchWork["shown"]> }>;

const Finished = (props: FinishedProps) => {
  const { work, destination, search, onOpenApp, planRef, lineId } = props;
  const { research, source } = props.shown;
  const picker = useFindingsPicker({
    ...{ research, drafter: work.drafter, isOffered: work.isFolded },
    ...{ describedBy: props.describedBy, onDrafting: props.onDrafting },
  });
  return (
    <ResearchResults
      {...{ research, search, destination, onOpenApp, planRef }}
      name={work.isFolded ? null : text.resultsFor({ excerpt: excerptOf(researchedText(source)) })}
      saysShortened={!work.text.isShortened}
      claimsFooter={picker.controls}
      footer={work.isFolded && <Again {...props} />}
      actionFor={(claim) =>
        claim.status === "not-checked" ? (
          <ClaimCheck
            {...{ claim, work, destination, lineId, planRef, onOpenApp }}
            researchId={research.researchId}
          />
        ) : (
          picker.boxFor(claim)
        )
      }
    />
  );
};

const Results = (props: ResultsProps) => {
  const { shown, stopped, isRunning } = props.work;
  if (isRunning) return null;
  if (stopped) return <StoppedResults {...stopped} planRef={props.planRef} />;
  // The key: a choice among the claims of one result says nothing about those of another.
  return shown && <Finished key={shown.research.researchId} {...props} shown={shown} />;
};

/** A result about an older text goes away with the button that had the focus. */
function useFocusAfterOutdated({ isOutdated }: ResearchWork, view: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const hasLostFocus = document.activeElement === document.body;
    if (isOutdated && hasLostFocus) view.current?.querySelector<HTMLElement>(START)?.focus();
  }, [isOutdated, view]);
}

/** SP2: what a text claims, and what the web says about it. */
export function ResearchTab(props: ResearchTabProps) {
  const { work, destination, search, mode, page, onOpenApp, onDrafting } = props;
  const id = useId();
  const [lineId, noteId, pageId, noticeId] = ["line", "note", "page", "notice"].map(
    (name) => `${id}-${name}`,
  ) as [string, string, string, string];
  const linked = [lineId, needsTextNote(work.text) && noteId, work.isOff && pageId];
  const describedBy = linked.filter(Boolean).join(" ");
  const planRef = useFocusPlan();
  const { view, focusLater } = useFocusLater();
  const start = () => {
    const outcome = work.start();
    if (outcome === "sent") planRef.current = "cancel";
    if (outcome === "missing") focusLater("textarea");
  };
  const isNotice = work.question?.kind === "notice";
  useFocusAfterOutdated(work, view);
  return (
    <div ref={view} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-balance">{text.title}</h2>
      <Announcement work={work} />
      <PageNotice id={pageId} page={page} isSelectionDiscarded={work.isSelectionDiscarded} />
      <Text {...{ work, mode, noteId }} />
      <NewText text={work} onAnswered={() => focusLater("textarea")} />
      {isNotice && <FirstSearchNotice id={noticeId} search={search} />}
      <DestinationLine
        id={lineId}
        line={lineOf(destination, search)}
        onChange={() => onOpenApp("providers")}
      />
      {work.job.status === "cancelled" && <p className="text-sm">{common.cancelled}</p>}
      <Action
        {...{ work, destination, planRef, describedBy, noticeId, start, focusLater, onOpenApp }}
      />
      <Results
        {...{ work, destination, search, onOpenApp, onDrafting }}
        {...{ planRef, lineId, describedBy, start }}
      />
    </div>
  );
}
