import { type ReactNode, useEffect, useId, useState } from "react";
import { fitSource } from "@/features/drafting/domain/fit-source";
import { isRepeated } from "@/features/drafting/ui/draft-error";
import {
  ACTION_CLASSES,
  DraftButton,
  lineOf,
  StatusWords,
  useStart,
  Working,
} from "@/features/drafting/ui/draft-parts";
import { type DraftWork, useDraftWork } from "@/features/drafting/ui/use-draft-work";
import { common } from "@/shared/i18n/en/common";
import { errors } from "@/shared/i18n/en/errors";
import { inPage } from "@/shared/i18n/en/in-page";
import type { Budget } from "@/shared/lib/text-budget";
import { useFocusPlan } from "@/shared/lib/use-focus-plan";
import type { Destination, PostContext } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import type { Reading } from "../../domain/page-adapter";
import { CardDrafts } from "./card-drafts";
import { CardError } from "./card-error";
import type { CardPage } from "./card-page";
import { ReplyTarget, SelectionNote } from "./reply-target";
import { SentText } from "./sent-text";
import { useViewState } from "./use-view-state";
import { useWaysOut, type WaysOut } from "./use-ways-out";

const text = inPage.card;
const noop = () => undefined;

/** The set that was made last by any card of this page. Its edits can stand in the way of another. */
let latestSetId: string | null = null;

type Ready = Readonly<{ destination: Destination; budget: Budget }>;
type Seen = Readonly<{ id: number; reading: Reading }>;

type NoticesProps = Readonly<{
  source: PostContext;
  isTooLong: boolean;
  onReadAgain: () => void;
  onPanel: () => void;
}>;

/** What the user must know about the text before sending it. */
const Notices = ({ source, isTooLong, onReadAgain, onPanel }: NoticesProps) => (
  <>
    {source.isShortened && (
      <Alert
        variant="info"
        actions={
          <Button variant="outline" size="sm" onClick={onReadAgain}>
            {inPage.buttons.readAgain}
          </Button>
        }
      >
        {text.shortened}
      </Alert>
    )}
    {source.hasMedia && <Alert variant="info">{text.textOnly}</Alert>}
    {source.text === "" && source.target && <Alert variant="info">{text.noPost}</Alert>}
    {isTooLong && (
      <Alert
        variant="info"
        actions={
          <Button variant="outline" size="sm" onClick={onPanel}>
            {errors.buttons.editInSidePanel}
          </Button>
        }
      >
        {common.source.tooLong}
      </Alert>
    )}
  </>
);

type NoTextProps = Readonly<{ onPanel: () => void; failure: ReactNode }>;
const NoText = ({ onPanel, failure }: NoTextProps) => (
  <>
    <Alert
      variant="info"
      actions={
        <Button size="sm" onClick={onPanel}>
          {inPage.buttons.openSidePanel}
        </Button>
      }
    >
      {text.noText}
    </Alert>
    {failure}
  </>
);

type SendingProps = Readonly<{
  work: DraftWork;
  page: CardPage;
  destination: Destination;
  lineId: string;
  ways: WaysOut;
  onInserted: () => void;
}>;

/** The button that sends, and what became of it. */
function Sending({ onInserted, ...props }: SendingProps) {
  const { work, page, destination, lineId, ways } = props;
  const planRef = useFocusPlan();
  const { view, start, question } = useStart(work, planRef);
  const { status, error, set } = work;
  const isBlocked = work.isOff || work.adjusting.isBusy;
  const isRepeat = error !== null && isRepeated(error, destination);
  const isRunning = status === "running";
  const hasDrafts = !isRunning && set !== null;
  return (
    <div ref={view} className="flex flex-col gap-3">
      <StatusWords {...{ work, destination }} />
      {isRunning && <Working planRef={planRef} onCancel={work.cancel} />}
      {!isRunning && error && (
        <CardError
          {...{ error, destination, planRef, ways, isBlocked }}
          source={work.text.source}
          describedBy={lineId}
          onTryAgain={() => start("retry")}
          onClose={page.close}
        />
      )}
      {!isRunning && !hasDrafts && !isRepeat && (
        <DraftButton {...{ work, planRef }} describedBy={lineId} onClick={() => start("draft")} />
      )}
      {!hasDrafts && question}
      {work.isBlockedByEdits && (
        <Alert
          variant="warning"
          actions={
            <Button size="sm" variant="outline" onClick={() => ways.openPanel(work.text.source)}>
              {inPage.buttons.openSidePanel}
            </Button>
          }
        >
          {text.editsElsewhere}
        </Alert>
      )}
      {hasDrafts && (
        <CardDrafts
          {...{ ...props, planRef, question, onInserted }}
          onNewDrafts={() => start("new")}
        />
      )}
    </div>
  );
}

/** Tells the frame whether this card may be thrown away when it folds, and the other cards its set. */
function useReport(work: DraftWork, page: CardPage) {
  const hasDrafts = work.set !== null;
  const isBusy = work.status === "running" || work.adjusting.isBusy;
  useEffect(() => page.report({ hasDrafts, isBusy }), [page, hasDrafts, isBusy]);
  const setId = work.set?.setId;
  useEffect(() => {
    if (setId) latestSetId = setId;
  }, [setId]);
}

type WorkProps = Readonly<{
  page: CardPage;
  seen: Seen;
  ready: Ready;
  isOff: boolean;
  isOpen: boolean;
  visit: number;
  onReadAgain: () => void;
  /** The user has said which comment is answered. */
  onChosen: (reading: Reading) => void;
  /** The worker says that the line on the screen is out of date. */
  onOutdated: () => void;
}>;

const isOutdated = (error: AppError | null) => error?.reason === "destination_changed";

/** Folded to one line, because LinkedIn's own button is what matters now. */
const Inserted = ({ onShow }: { onShow: () => void }) => (
  <div className="flex flex-col items-start gap-2">
    <p role="status">{text.insert.done}</p>
    <Button variant="outline" size="sm" onClick={onShow}>
      {inPage.buttons.showDrafts}
    </Button>
  </div>
);

/** The work on the text of this card, with what the frame and the other cards must know of it. */
function useCardWork({ page, seen, ready, isOff, isOpen, onOutdated }: WorkProps) {
  const work = useDraftWork({
    ...{ tabId: null, workspace: null, isOff, ...ready, onStored: noop },
    incoming: { incomingId: String(seen.id), tab: "draft", source: seen.reading.source },
    latestSetId: () => latestSetId,
  });
  useReport(work, page);
  const { saveNow } = work.drafts;
  useEffect(() => {
    if (!isOpen) saveNow();
  }, [isOpen, saveNow]);
  // The signal of the change did not arrive (AC-032c).
  const wasRefused = isOutdated(work.error) || isOutdated(work.adjusting.error);
  useEffect(() => {
    if (wasRefused) onOutdated();
  }, [wasRefused, onOutdated]);
  return work;
}

type TextPartProps = Pick<WorkProps, "ready" | "onReadAgain"> &
  Readonly<{
    work: DraftWork;
    shown: PostContext;
    onPanel: () => void;
    onChangeTarget: (() => void) | null;
  }>;

/** Which text is sent, and what is to be known about it. */
const TextPart = ({ work, shown, ready, onChangeTarget, ...ways }: TextPartProps) => {
  const fitted = fitSource({ source: shown, budget: ready.budget });
  const isBefore = work.set === null && work.status !== "running";
  return (
    <>
      {isBefore && <Notices source={shown} isTooLong={work.fit.isPartial} {...ways} />}
      <SentText
        source={fitted.status === "fits" ? fitted.source : shown}
        onChangeTarget={isBefore ? onChangeTarget : null}
      />
      {shown.origin === "selection" && <SelectionNote />}
    </>
  );
};

/** On to SP2 with this post. Opening the panel sends nothing to anybody. */
const Research = ({ source }: { source: PostContext }) => {
  const ways = useWaysOut();
  return (
    <>
      <Button
        variant="outline"
        className={ACTION_CLASSES}
        onClick={() => ways.openPanel(source, "research")}
      >
        {inPage.buttons.research}
      </Button>
      <p role="status" className="sr-only">
        {ways.isPanelOpen && text.researchOpened}
      </p>
      {ways.failure}
    </>
  );
};

/** Everything about one post. It stays mounted while the card is folded, and holds the drafts. */
function PostWork(props: WorkProps) {
  const { page, seen, ready, visit, onReadAgain, onChosen } = props;
  const { destination } = ready;
  const { reading } = seen;
  const work = useCardWork(props);
  const lineId = `${useId()}-line`;
  const ways = useWaysOut();
  const [insertedAt, setInsertedAt] = useState(0);
  const [choosingFor, setChoosingFor] = useState<Seen | null>(null);

  const shown = work.set?.source ?? work.text.source;
  const onPanel = () => ways.openPanel(shown);
  if (reading.replyTarget === "uncertain" || choosingFor === seen) {
    const onCancel = choosingFor === seen ? () => setChoosingFor(null) : null;
    return <ReplyTarget {...{ page, onChosen, onCancel }} source={reading.source} />;
  }
  if (shown.text === "" && shown.target === null) {
    return <NoText {...{ onPanel }} failure={ways.failure} />;
  }
  const showDrafts = () => {
    setInsertedAt(0);
    page.focusTitle();
  };
  if (insertedAt === visit) return <Inserted onShow={showDrafts} />;
  const onChangeTarget = page.kind === "reply" ? () => setChoosingFor(seen) : null;
  const onInserted = () => {
    work.drafts.reportUse("insert");
    setInsertedAt(visit);
  };
  return (
    <div className="flex flex-col gap-3" onBlur={work.drafts.saveNow}>
      <TextPart {...{ work, shown, ready, onReadAgain, onPanel, onChangeTarget }} />
      <DestinationLine
        id={lineId}
        line={lineOf(destination)}
        onChange={() => ways.openSetup("providers")}
      />
      <Sending {...{ work, page, destination, lineId, ways, onInserted }} />
      {shown.text !== "" && <Research source={shown} />}
    </div>
  );
}

/** What stands in the way of drafting, in place of it or above the drafts that are there. */
const Obstacle = ({ hasFailed }: { hasFailed: boolean }) => {
  const ways = useWaysOut();
  if (hasFailed) return <Alert variant="danger">{text.noAnswer}</Alert>;
  return (
    <>
      <Alert
        variant="info"
        actions={
          <Button size="sm" onClick={() => ways.openSetup("connect")}>
            {inPage.buttons.openSetup}
          </Button>
        }
      >
        {text.noProvider}
      </Alert>
      {ways.failure}
    </>
  );
};

/** Reads the post at each opening, until there are drafts from it. */
function useReading(page: CardPage, visit: number, mayRead: boolean) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const [seenVisit, setSeenVisit] = useState(0);
  const take = (reading: Reading | null) =>
    setSeen((before) => reading && { id: (before?.id ?? 0) + 1, reading });
  const read = () => take(page.read());
  // Not in an effect, so that nobody ever sees the text of an earlier opening.
  if (visit !== seenVisit) {
    setSeenVisit(visit);
    if (mayRead) read();
  }
  return { seen, read, take };
}

type CardProps = Readonly<{
  page: CardPage;
  /** Counts how often the user has opened the card. */
  visit: number;
  isOpen: boolean;
}>;

/** IP2: the text, where it goes, and three drafts. */
export function Card({ page, visit, isOpen }: CardProps) {
  const { data, hasFailed, isAsking, askAgain } = useViewState(visit, isOpen);
  const [kept, setKept] = useState<Ready | null>(null);
  const [isInUse, setInUse] = useState(false);
  const { seen, read, take } = useReading(page, visit, !isInUse);
  const [port] = useState<CardPage>(() => ({
    ...page,
    report: (work) => {
      setInUse(work.hasDrafts || work.isBusy);
      page.report(work);
    },
  }));

  const now =
    data?.destination && data.textBudget
      ? { destination: data.destination, budget: data.textBudget }
      : null;
  // The drafts stay when the provider goes.
  const isSame = kept && now && JSON.stringify(kept) === JSON.stringify(now);
  if (now && !isSame) setKept(now);
  const ready = now ?? (isInUse ? kept : null);

  const isKnown = data !== null || hasFailed;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {isKnown && (hasFailed || !now) && <Obstacle hasFailed={hasFailed} />}
      {!seen && <Alert variant="warning">{text.gone}</Alert>}
      {ready && seen && (
        <PostWork
          {...{ page: port, seen, ready, isOpen, visit }}
          isOff={isAsking || hasFailed || !now}
          onReadAgain={read}
          onChosen={take}
          onOutdated={askAgain}
        />
      )}
    </div>
  );
}
