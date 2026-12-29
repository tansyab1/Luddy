import { type ReactNode, useId, useState } from "react";
import { drafting } from "@/shared/i18n/en/drafting";
import { type FocusPlan, useFocusPlan } from "@/shared/lib/use-focus-plan";
import type { Destination, PublicState } from "@/shared/messaging/contracts";
import { DestinationLine } from "@/shared/ui/destination-line";
import { needsTextNote } from "@/shared/ui/source-text";
import { DraftError, isRepeated, type OpenRoute } from "./draft-error";
import { DRAFT_ACTION, DraftButton, lineOf, StatusWords, useStart, Working } from "./draft-parts";
import { KeptDrafts } from "./kept-drafts";
import { NewText, PageNotice, SourceForm } from "./source-form";
import type { DraftWork } from "./use-draft-work";

type DraftTabProps = Readonly<{
  work: DraftWork;
  destination: Destination;
  /** The page beside the panel, as far as Luddy knows it. */
  page: PublicState["page"];
  /** Set from outside if a start in Research leads here, so that the focus comes along. */
  planRef?: FocusPlan;
  /** Opens the page of the app page that can put something right. */
  onOpenApp: (route: OpenRoute) => void;
}>;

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
export function DraftTab(props: DraftTabProps) {
  const { work, destination, page, onOpenApp } = props;
  const { text, status, set, isOff } = work;
  const id = useId();
  const [lineId, noteId, pageId] = [`${id}-line`, `${id}-note`, `${id}-page`];
  const linked = [lineId, needsTextNote(text) && noteId, isOff && pageId];
  const describedBy = linked.filter(Boolean).join(" ");
  const ownPlan = useFocusPlan();
  const planRef = props.planRef ?? ownPlan;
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
      <NewText text={text} onAnswered={() => ways.focusLater("textarea")} />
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
