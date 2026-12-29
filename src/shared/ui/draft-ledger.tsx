import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { SENT_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { findGaps, type Gap } from "@/shared/lib/gaps";
import { type FocusPlan, useFocusPlan } from "@/shared/lib/use-focus-plan";
import type { Draft, DraftChange } from "@/shared/messaging/contracts";
import { Accordion } from "./accordion";
import { FieldError } from "./field";
import { Textarea } from "./textarea";
import {
  Adjusting,
  DraftActions,
  DraftResult,
  type InsertAction,
  type Surface,
} from "./draft-actions";
import { DraftRowContext } from "./draft-row";
import { FillInNotice, SampleNotice } from "./fill-in-notice";
import { InlineQuestion } from "./inline-question";

const COPIED_MS = 4_000;

export type ShownDraft = Draft & Readonly<{ editedText: string | null }>;

/** Changing one draft with a request. One at a time, and the other drafts stay usable. */
export type DraftAdjusting = Readonly<{
  /** The draft that the last request was for, and what it asked for. */
  last: Readonly<{ draftId: string; kind: DraftChange["kind"] }> | null;
  isBusy: boolean;
  /** The user has ended the last request. */
  isCancelled: boolean;
  /** Nothing can be sent from this page, or something else is being sent. */
  isBlocked: boolean;
  /** The changes that can be undone, by draft. */
  adjusted: ReadonlyMap<string, DraftChange["kind"]>;
  /** Why the last request failed, to stand at its draft. */
  notice: ReactNode;
  /** The ID of the line that says where text goes. */
  describedBy: string;
  change: (draftId: string, change: DraftChange) => void;
  cancel: () => void;
  undo: (draftId: string) => void;
}>;

type Field = RefObject<HTMLTextAreaElement | null>;

/** What the way into the comment box needs to know of an open draft. */
export type InsertDraft = Readonly<{ text: string; hasGap: boolean; goToGap: () => void }>;
/** `below`: a question or a message about it. */
export type UseInsertion = (draft: InsertDraft) => Readonly<{
  action: InsertAction | null;
  button?: RefObject<HTMLButtonElement | null>;
  below: ReactNode;
}>;
const useNoInsertion: UseInsertion = () => ({ action: null, below: null });

function useCopy(field: Field, onCopied: () => void) {
  // An object, so that copying twice starts the time again.
  const [result, setResult] = useState<Readonly<{ status: "copied" | "failed" }> | null>(null);
  useEffect(() => {
    if (result?.status !== "copied") return;
    const timer = setTimeout(() => setResult(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Chrome or the browser's policy refused. The user can still copy by hand (AC-009c).
      field.current?.focus();
      field.current?.select();
      setResult({ status: "failed" });
      return;
    }
    setResult({ status: "copied" });
    onCopied();
  };
  return { status: result?.status ?? null, copy, reset: () => setResult(null) };
}

const isFilled = (gaps: readonly Gap[]): gaps is readonly [Gap, ...Gap[]] => gaps.length > 0;

type OpenDraftProps = Readonly<{
  draft: ShownDraft;
  /** The last change could not be stored. */
  isUnsaved: boolean;
  surface: Surface;
  adjusting: DraftAdjusting;
  planRef: FocusPlan;
  useInsertion?: UseInsertion | undefined;
  onEdit: (text: string) => void;
  onCopied: () => void;
}>;

/** Copying, with a question before it as long as a gap is left. */
function useGuardedCopy(text: string, field: Field, onCopied: () => void) {
  const { status, copy, reset } = useCopy(field, onCopied);
  const [isAsking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const gaps = findGaps(text);
  const goToGap = () => {
    setAsking(false);
    const [gap] = gaps;
    if (!gap) return;
    field.current?.focus();
    field.current?.setSelectionRange(gap.start, gap.end);
  };
  const leave = () => {
    setAsking(false);
    button.current?.focus();
  };
  const start = () => {
    if (isFilled(gaps)) return setAsking(true);
    void copy(text);
  };
  const question = isAsking && isFilled(gaps) && (
    <InlineQuestion
      question={drafting.gap.left}
      keep={{ label: drafting.buttons.fillGap, onChoose: goToGap }}
      proceed={{
        label: drafting.buttons.copyAnyway,
        onChoose: () => {
          leave();
          void copy(text);
        },
      }}
      onEscape={leave}
    />
  );
  return { status, reset, button, gaps, goToGap, start, question };
}

type DraftFieldProps = Pick<OpenDraftProps, "draft" | "isUnsaved" | "onEdit"> &
  Readonly<{
    text: string;
    isBusy: boolean;
    copying: Pick<ReturnType<typeof useGuardedCopy>, "status" | "reset" | "gaps" | "goToGap">;
    fieldRef: Field;
  }>;

/** The text, and below it what is wrong with it. */
const DraftField = (props: DraftFieldProps) => {
  const { draft, text, isUnsaved, isBusy, fieldRef } = props;
  const { status, reset, gaps, goToGap } = props.copying;
  const idOf = (what: string) => `${what}-${draft.draftId}`;
  const [copyErrorId, saveErrorId, gapId] = [idOf("copy-failed"), idOf("unsaved"), idOf("gap")];
  const sampleId = idOf("sample");
  const describedBy = [
    draft.quotesSample && sampleId,
    isFilled(gaps) && gapId,
    status === "failed" && copyErrorId,
    isUnsaved && saveErrorId,
  ].filter(Boolean);
  return (
    <>
      <Textarea
        ref={fieldRef}
        variant="draft"
        aria-label={drafting.draftName({ angle: drafting.angles[draft.angle] })}
        aria-describedby={describedBy.join(" ") || undefined}
        maxLength={SENT_TEXT_MAX_CHARS}
        value={text}
        isBusy={isBusy}
        onChange={(event) => {
          props.onEdit(event.target.value);
          if (status === "failed") reset();
        }}
      />
      {draft.quotesSample && <SampleNotice id={sampleId} />}
      {isFilled(gaps) && <FillInNotice id={gapId} text={text} gaps={gaps} onGo={goToGap} />}
      {isUnsaved && (
        <FieldError id={saveErrorId} isAlert>
          {drafting.notSaved}
        </FieldError>
      )}
      {status === "failed" && (
        <FieldError id={copyErrorId} isAlert>
          {drafting.copyFailed}
        </FieldError>
      )}
    </>
  );
};

const Cancelled = () => (
  <p role="status" className="text-sm">
    {common.cancelled}
  </p>
);

/** What stands in an open row. A model wrote the text, so it is only ever shown as text. */
const OpenDraft = ({ useInsertion = useNoInsertion, ...props }: OpenDraftProps) => {
  const { draft, surface, adjusting, planRef } = props;
  const { draftId } = draft;
  const field = useRef<HTMLTextAreaElement>(null);
  const text = draft.editedText ?? draft.text;
  const { button, start, question, ...copying } = useGuardedCopy(text, field, props.onCopied);
  const { status, gaps, goToGap } = copying;
  const hasGap = isFilled(gaps);
  const { action, button: insertButton, below } = useInsertion({ text, hasGap, goToGap });
  const kind = adjusting.last?.draftId === draftId ? adjusting.last.kind : null;
  const isBusy = kind !== null && adjusting.isBusy;
  const notice = kind !== null && !isBusy ? adjusting.notice : null;
  const focusOnDraft = () => field.current?.focus();
  const undo = () => {
    adjusting.undo(draftId);
    focusOnDraft();
  };
  return (
    <div className="flex flex-col gap-2">
      <DraftField {...props} {...{ text, isBusy, copying }} fieldRef={field} />
      {kind !== null && isBusy ? (
        <Adjusting kind={kind} planRef={planRef} onCancel={adjusting.cancel} />
      ) : (
        <DraftActions
          {...{ surface, planRef, insertButton }}
          insertion={action}
          copyButton={button}
          isEmpty={text.trim() === ""}
          isBlocked={adjusting.isBlocked || adjusting.isBusy}
          describedBy={adjusting.describedBy}
          onCopy={start}
          onChange={(change) => adjusting.change(draftId, change)}
          takesFocus={!notice}
          lastKind={kind}
        />
      )}
      {question}
      {below}
      <DraftResult
        copied={status === "copied" ? drafting.copied[surface] : null}
        adjusted={adjusting.adjusted.get(draftId) ?? null}
        isQuoting={draft.quotesSample === true}
        onUndo={isBusy ? null : undo}
      />
      {kind !== null && adjusting.isCancelled && <Cancelled />}
      <DraftRowContext value={{ planRef, focusOnDraft }}>{notice}</DraftRowContext>
    </div>
  );
};

type DraftLedgerProps = Readonly<{
  surface: Surface;
  drafts: readonly ShownDraft[];
  /** The IDs of drafts whose last change could not be stored. */
  unsaved: ReadonlySet<string>;
  adjusting: DraftAdjusting;
  onEdit: (draftId: string, text: string) => void;
  onCopied: () => void;
  /** Only in LinkedIn's page. It must stay the same function. */
  useInsertion?: UseInsertion;
  /** What concerns all drafts, for example "New drafts". */
  footer?: ReactNode;
}>;

/** Three drafts, of which one is open. Give it the ID of the set as `key`. */
export function DraftLedger(props: DraftLedgerProps) {
  const { surface, drafts, unsaved, adjusting, onEdit, onCopied, footer, useInsertion } = props;
  const [openId, setOpenId] = useState(drafts[0]?.draftId ?? "");
  const planRef = useFocusPlan();
  const items = drafts.map((draft) => ({
    value: draft.draftId,
    label: drafting.angles[draft.angle],
    preview: draft.editedText ?? draft.text,
    content: (
      <OpenDraft
        {...{ draft, surface, adjusting, planRef, onCopied, useInsertion }}
        isUnsaved={unsaved.has(draft.draftId)}
        onEdit={(text) => onEdit(draft.draftId, text)}
      />
    ),
  }));
  return (
    <div className="flex flex-col gap-3">
      <Accordion
        items={items}
        value={openId}
        onValueChange={setOpenId}
        headingLevel={3}
        // The card itself is the container there, and it is wider than this list.
        {...(surface === "page" && { className: "@container-normal" })}
      />
      {footer}
      <p className="text-xs text-muted-foreground">{common.neverPosts}</p>
    </div>
  );
}
