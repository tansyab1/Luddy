import { type ReactNode, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { inPage } from "@/shared/i18n/en/in-page";
import { Alert } from "@/shared/ui/alert";
import type { InsertDraft, UseInsertion } from "@/shared/ui/draft-ledger";
import { InlineChoices, InlineQuestion } from "@/shared/ui/inline-question";
import type { InsertMode } from "../../domain/page-adapter";
import type { CardPage } from "./card-page";

const { insert: text } = inPage.card;
const { buttons } = inPage;

/** `gap` and `has-text` are questions, the others are messages. */
type Step = "gap" | "has-text" | "closed" | "failed" | null;

type BelowProps = Readonly<{
  step: Step;
  onFillGap: () => void;
  onAnyway: () => void;
  onMode: (mode: InsertMode) => void;
  onLeave: () => void;
}>;

const Below = ({ step, onFillGap, onAnyway, onMode, onLeave }: BelowProps): ReactNode => {
  if (step === "gap") {
    return (
      <InlineQuestion
        question={drafting.gap.left}
        keep={{ label: drafting.buttons.fillGap, onChoose: onFillGap }}
        proceed={{ label: buttons.insertAnyway, onChoose: onAnyway }}
        onEscape={onLeave}
      />
    );
  }
  if (step === "has-text") {
    return (
      <InlineChoices
        question={text.hasText}
        choices={[
          { label: buttons.addAfter, onChoose: () => onMode("append") },
          { label: buttons.replace, onChoose: () => onMode("replace") },
          { label: common.buttons.cancel, onChoose: onLeave },
        ]}
        onEscape={onLeave}
      />
    );
  }
  if (step === "closed") return <Alert variant="info">{text.closed}</Alert>;
  return step === "failed" && <Alert variant="danger">{text.failed}</Alert>;
};

/**
 * Puts a draft into the comment box of the same post (R-007). Luddy never opens a box, never guesses
 * between two, and never touches words of the user without a question.
 */
export const insertionInto = (page: CardPage, onInserted: () => void): UseInsertion =>
  function useInsertion({ text: draft, hasGap, goToGap }: InsertDraft) {
    const button = useRef<HTMLButtonElement>(null);
    const [step, setStep] = useState<Step>(null);
    const isBusy = useRef(false);

    const insert = async (mode: InsertMode) => {
      if (isBusy.current) return;
      isBusy.current = true;
      setStep(null);
      const result = await page.insert(draft, mode);
      isBusy.current = false;
      if (result.ok) return onInserted();
      const { reason } = result;
      setStep(reason === "has-text" || reason === "closed" ? reason : "failed");
    };
    const goToBox = () => {
      const state = page.composerState();
      if (state === "empty") void insert("fill");
      else setStep(state === "unclear" ? "failed" : state);
    };
    const leave = () => {
      setStep(null);
      button.current?.focus();
    };
    const fillGap = () => {
      setStep(null);
      goToGap();
    };
    return {
      action: {
        label: buttons.insert,
        start: () => (hasGap ? setStep("gap") : goToBox()),
        hasFailed: step === "failed",
      },
      button,
      below: (
        <Below
          step={step}
          onFillGap={fillGap}
          onAnyway={goToBox}
          onMode={(mode) => void insert(mode)}
          onLeave={leave}
        />
      ),
    };
  };
