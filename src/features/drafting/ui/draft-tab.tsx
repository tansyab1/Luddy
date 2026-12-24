import { useEffect, useId, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import type { Destination } from "@/shared/messaging/contracts";
import { LedgerPlaceholder } from "@/shared/ui/accordion";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import { needsTextNote, SourceText } from "@/shared/ui/source-text";
import { DraftError, isRepeated } from "./draft-error";
import { DraftLedger } from "./draft-ledger";
import type { DraftWork } from "./use-draft-work";
import { type FocusPlan, useCancelFocus, useFocusPlan, useOutcomeFocus } from "./use-focus-plan";

const STILL_WORKING_AFTER_MS = 10_000;
const EXCERPT_MAX_CHARS = 60;
const LABELS = Object.values(drafting.angles);
const ACTION_CLASSES = "w-full @regular:w-auto @regular:self-start";

function excerptOf(text: string): string {
  const letters = Array.from(text.trim().replace(/\s+/g, " "));
  if (letters.length <= EXCERPT_MAX_CHARS) return letters.join("");
  return `${letters.slice(0, EXCERPT_MAX_CHARS).join("").trimEnd()}…`;
}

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

type ActionProps = Readonly<{ planRef: FocusPlan; describedBy: string; onClick: () => void }>;

const DraftButton = ({ planRef, describedBy, onClick }: ActionProps) => {
  const button = useOutcomeFocus<HTMLButtonElement>(planRef);
  return (
    <Button
      ref={button}
      data-action="draft"
      size="lg"
      className={ACTION_CLASSES}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {drafting.buttons.draftComments}
    </Button>
  );
};

const Drafts = ({ work, planRef }: { work: DraftWork; planRef: FocusPlan }) => {
  const heading = useOutcomeFocus<HTMLHeadingElement>(planRef);
  if (!work.set) return null;
  const { setId, sourceText, drafts } = work.set;
  return (
    <section aria-labelledby={`drafts-${setId}`} className="mt-2 flex flex-col gap-3">
      <h2
        ref={heading}
        id={`drafts-${setId}`}
        tabIndex={-1}
        dir="auto"
        className="text-lg font-semibold wrap-anywhere outline-none"
      >
        {drafting.draftsFor({ excerpt: excerptOf(sourceText) })}
      </h2>
      <DraftLedger
        key={setId}
        surface="panel"
        drafts={drafts}
        unsaved={work.unsaved}
        onEdit={work.edit}
        onCopied={work.reportCopy}
      />
    </section>
  );
};

/** What happens or has happened, in words. The first two are visible, the last is only announced. */
const StatusWords = ({ work, destination }: Pick<DraftTabProps, "work" | "destination">) => {
  const { providerLabel: provider, model } = destination;
  const words: Partial<Record<DraftWork["status"], string>> = {
    running: drafting.writing({ provider, model }),
    cancelled: common.cancelled,
    done: drafting.ready,
  };
  const isVisible = work.status === "running" || work.status === "cancelled";
  return (
    <p role="status" className={isVisible ? "text-sm wrap-anywhere" : "sr-only"}>
      {words[work.status]}
    </p>
  );
};

type DraftTabProps = Readonly<{
  work: DraftWork;
  destination: Destination;
  /** Opens the page of the app page that can put something right. */
  onOpenApp: (route: "providers" | "consent") => void;
}>;

/** The text of the post, and what is known about it. */
const Post = ({ post, noteId }: { post: DraftWork["post"]; noteId: string }) => (
  <>
    {!post.isFolded && <p>{drafting.help}</p>}
    <SourceText
      origin={post.origin}
      isChanged={post.isChanged}
      isFolded={post.isFolded}
      fields={[
        {
          name: "post",
          label: drafting.postText,
          value: post.text,
          ...(post.isMissing && { error: drafting.postTextMissing }),
        },
      ]}
      onFieldChange={(_name, value) => post.change(value)}
      onEdit={post.unfold}
      noteId={noteId}
    />
  </>
);

const lineOf = ({ draftText, icon }: Destination) =>
  ({ text: draftText, icons: [icon === "device" ? "device" : "cloud"] }) as const;

/** SP1: paste, draft, edit, copy. */
export function DraftTab({ work, destination, onOpenApp }: DraftTabProps) {
  const { post, status, error, set } = work;
  const id = useId();
  const [lineId, noteId] = [`${id}-line`, `${id}-note`];
  const describedBy = needsTextNote(post) ? `${lineId} ${noteId}` : lineId;
  const planRef = useFocusPlan();
  const view = useRef<HTMLDivElement>(null);
  const focusOn = (selector: string) => view.current?.querySelector<HTMLElement>(selector)?.focus();

  const openProviders = () => onOpenApp("providers");
  const start = () => {
    if (work.start()) planRef.current = "cancel";
    else focusOn("textarea");
  };
  /** The error is solved, so its message goes away and the focus with it. */
  const goOn = () => {
    work.dismissError();
    focusOn("[data-action=draft]");
  };
  const isRunning = status === "running";
  const hasDraftButton = !isRunning && !post.isFolded && !(error && isRepeated(error, destination));
  return (
    <div ref={view} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-balance">{drafting.title}</h2>
      <Post post={post} noteId={noteId} />
      <DestinationLine id={lineId} line={lineOf(destination)} onChange={openProviders} />
      <StatusWords work={work} destination={destination} />
      {isRunning && <Working planRef={planRef} onCancel={work.cancel} />}
      {error && (
        <DraftError
          error={error}
          destination={destination}
          planRef={planRef}
          describedBy={describedBy}
          onTryAgain={start}
          onEditText={() => focusOn("textarea")}
          onOpenApp={onOpenApp}
          onAllowed={goOn}
        />
      )}
      {hasDraftButton && (
        <DraftButton planRef={planRef} describedBy={describedBy} onClick={start} />
      )}
      {!isRunning && set && <Drafts work={work} planRef={planRef} />}
    </div>
  );
}
