/** What a user can do with one draft (FR-5, FR-6). Shared with LinkedIn's page: no portal. */
import { Check } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { type FocusPlan, useCancelFocus } from "@/shared/lib/use-focus-plan";
import { useEscape } from "@/shared/lib/use-escape";
import type { DraftChange } from "@/shared/messaging/contracts";
import { Button } from "./button";
import { Field } from "./field";
import { RadioGroup } from "./radio-group";

const { buttons, tone: toneTexts } = drafting;
const TONES = Object.entries(toneTexts.options).map(([value, title]) => ({ value, title }));
type Tone = keyof typeof toneTexts.options;

/** `panel`: Copy is the main action. `page`: the comment box is beside the drafts. */
export type Surface = "panel" | "page";

type TonePickerProps = Readonly<{
  describedBy: string;
  onApply: (tone: Tone) => void;
  onEscape: () => void;
}>;

/** Arrows choose, and only Apply sends. Esc closes it. */
const TonePicker = ({ describedBy, onApply, onEscape }: TonePickerProps) => {
  const [tone, setTone] = useState<Tone | "">("");
  const [isMissing, setMissing] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const focusOnFirst = () => picker.current?.querySelector<HTMLElement>("[role=radio]")?.focus();
  useEffect(focusOnFirst, []);
  useEscape(picker, onEscape);
  const apply = () => {
    if (tone !== "") return onApply(tone);
    setMissing(true);
    focusOnFirst();
  };
  return (
    <div ref={picker} className="flex flex-col items-start gap-3 border-l-2 border-border pl-3">
      <Field
        label={toneTexts.name}
        isGroup
        isSubmitError
        {...(isMissing && { error: toneTexts.missing })}
      >
        <RadioGroup
          options={TONES}
          value={tone}
          onValueChange={(value) => {
            setTone(value as Tone);
            setMissing(false);
          }}
          className="flex-row flex-wrap gap-x-5"
        />
      </Field>
      <Button size="sm" aria-describedby={describedBy} onClick={apply}>
        {buttons.apply}
      </Button>
    </div>
  );
};

/** The button that puts a draft into the comment box. Only a surface in LinkedIn's page has it. */
export type InsertAction = Readonly<{
  label: string;
  start: () => void;
  /** Copy is the way on. */
  hasFailed: boolean;
}>;

type ActionsProps = Readonly<{
  surface: Surface;
  insertion: InsertAction | null;
  insertButton: RefObject<HTMLButtonElement | null> | undefined;
  copyButton: RefObject<HTMLButtonElement | null>;
  isEmpty: boolean;
  /** Nothing can be sent now: a request runs, or Luddy is off on this page. */
  isBlocked: boolean;
  /** Where the text goes. */
  describedBy: string;
  onCopy: () => void;
  onChange: (change: DraftChange) => void;
  /** Whether a button here takes the focus that Cancel had. An error message comes first. */
  takesFocus: boolean;
  planRef: FocusPlan;
  /** The change that was asked for last. Its button gets the focus back. */
  lastKind: DraftChange["kind"] | null;
}>;

/** The buttons that ask the AI for another version. */
function useChangeButtons({ takesFocus, planRef, lastKind, onChange }: ActionsProps) {
  const [isToneOpen, setToneOpen] = useState(false);
  const shorter = useRef<HTMLButtonElement>(null);
  const changeTone = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!takesFocus) return;
    const last = lastKind === "tone" ? changeTone : shorter;
    if (planRef.current === "outcome") last.current?.focus();
    planRef.current = null;
  }, [takesFocus, planRef, lastKind]);

  const send = (change: DraftChange) => {
    planRef.current = "cancel";
    onChange(change);
  };
  const closeTone = () => {
    setToneOpen(false);
    changeTone.current?.focus();
  };
  const toggleTone = () => (isToneOpen ? closeTone() : setToneOpen(true));
  return { shorter, changeTone, isToneOpen, send, closeTone, toggleTone };
}

type MainProps = Pick<
  ActionsProps,
  "surface" | "copyButton" | "isEmpty" | "onCopy" | "insertion" | "insertButton"
>;

/** What brings the draft into the comment box. One of the two is the main action. */
const MainActions = (props: MainProps) => {
  const { surface, copyButton, insertButton, isEmpty, onCopy, insertion } = props;
  const isCopyMain = surface === "panel" || !insertion || insertion.hasFailed;
  return (
    <div className="flex flex-wrap gap-2">
      {insertion && (
        <Button
          ref={insertButton}
          variant={isCopyMain ? "outline" : "default"}
          disabled={isEmpty}
          onClick={insertion.start}
        >
          {insertion.label}
        </Button>
      )}
      <Button
        ref={copyButton}
        variant={isCopyMain ? "default" : "outline"}
        disabled={isEmpty}
        onClick={onCopy}
      >
        {common.buttons.copy}
      </Button>
    </div>
  );
};

/** Insert, Copy, Shorter and Change tone. In a narrow container they stand in two rows. */
export function DraftActions(props: ActionsProps) {
  const { isEmpty, isBlocked, describedBy } = props;
  const { shorter, changeTone, isToneOpen, send, closeTone, toggleTone } = useChangeButtons(props);
  const cannotSend = isEmpty || isBlocked;
  const quiet = { variant: "ghost", disabled: cannotSend } as const;
  const isPicking = isToneOpen && !cannotSend;
  const shorten = () => send({ kind: "shorten" });
  return (
    <>
      <div className="flex flex-col items-start gap-2 @regular:flex-row @regular:flex-wrap @regular:justify-between">
        <MainActions {...props} />
        <div className="-ml-3 flex flex-wrap gap-x-1 @regular:ml-0">
          <Button ref={shorter} {...quiet} aria-describedby={describedBy} onClick={shorten}>
            {buttons.shorter}
          </Button>
          <Button ref={changeTone} {...quiet} aria-expanded={isPicking} onClick={toggleTone}>
            {buttons.changeTone}
          </Button>
        </div>
      </div>
      {isPicking && (
        <TonePicker
          describedBy={describedBy}
          onApply={(tone) => send({ kind: "tone", tone })}
          onEscape={closeTone}
        />
      )}
    </>
  );
}

type AdjustingProps = Readonly<{
  kind: DraftChange["kind"];
  planRef: FocusPlan;
  onCancel: () => void;
}>;

/** Stands in the place of the actions while a request for this draft runs. */
export const Adjusting = ({ kind, planRef, onCancel }: AdjustingProps) => {
  const cancel = useCancelFocus(planRef);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button ref={cancel} variant="outline" onClick={onCancel}>
        {common.buttons.cancel}
      </Button>
      <p role="status" className="min-w-0 text-sm text-muted-foreground">
        {drafting.adjusting[kind]}
      </p>
    </div>
  );
};

type ResultProps = Readonly<{
  copied: string | null;
  /** What was done to the draft last, while it can be undone. */
  adjusted: DraftChange["kind"] | null;
  /** The changed text may repeat a writing sample. The notice at the draft is not announced. */
  isQuoting: boolean;
  /** Null while the draft changes again: its result would replace the text that Undo brings back. */
  onUndo: (() => void) | null;
}>;

const Words = ({ children }: { children: ReactNode }) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <Check aria-hidden="true" strokeWidth={1.75} className="size-4 shrink-0 text-success" />
    <span className="min-w-0">{children}</span>
  </span>
);

/** What has just happened, in words, with the way back. */
export const DraftResult = ({ copied, adjusted, isQuoting, onUndo }: ResultProps) => (
  <div className={adjusted || copied ? "flex flex-wrap items-center gap-x-3 text-sm" : "sr-only"}>
    <p role="status" className="flex min-w-0 flex-wrap gap-x-3">
      {adjusted && <Words>{drafting.adjusted[adjusted]}</Words>}
      {adjusted && isQuoting && <span className="sr-only">{drafting.quotesSample}</span>}
      {copied && <Words>{copied}</Words>}
    </p>
    {adjusted && onUndo && (
      <Button variant="link" size="sm" className="px-0" onClick={onUndo}>
        {common.buttons.undo}
      </Button>
    )}
  </div>
);
