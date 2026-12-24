import { type ReactNode, useEffect, useId, useRef } from "react";
import { useEscape } from "@/shared/lib/use-escape";
import { Button } from "./button";

type Choice = Readonly<{ label: string; onChoose: () => void }>;
type InlineQuestionProps = Readonly<{
  question: string;
  /** Keeps the user's text. It comes first. */
  keep: Choice;
  /** Goes on, and the text or its gap is lost sight of. */
  proceed: Choice;
  /** Esc: as if nobody had asked. Give the focus back to the button that led here. */
  onEscape: () => void;
}>;

type FrameProps = Pick<InlineQuestionProps, "question" | "onEscape"> &
  Readonly<{ children: ReactNode }>;

const QuestionFrame = ({ question, onEscape, children }: FrameProps) => {
  const id = useId();
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => text.current?.focus(), []);
  const group = useRef<HTMLDivElement>(null);
  useEscape(group, onEscape);
  return (
    <div
      ref={group}
      role="group"
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-md bg-warning-subtle p-3 text-sm text-foreground"
    >
      <p ref={text} id={id} tabIndex={-1} className="font-semibold outline-none">
        {question}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
};

/**
 * Asks at the place where something would be lost. No dialog and no portal, so it also works inside
 * LinkedIn's page. It takes the focus when it appears.
 */
export const InlineQuestion = ({ keep, proceed, ...frame }: InlineQuestionProps) => (
  <QuestionFrame {...frame}>
    <Button size="sm" onClick={keep.onChoose}>
      {keep.label}
    </Button>
    <Button size="sm" variant="outline" onClick={proceed.onChoose}>
      {proceed.label}
    </Button>
  </QuestionFrame>
);

type InlineChoicesProps = Pick<InlineQuestionProps, "question" | "onEscape"> &
  Readonly<{ choices: readonly Choice[] }>;

/** The same with any number of answers, of which none is suggested. */
export const InlineChoices = ({ choices, ...frame }: InlineChoicesProps) => (
  <QuestionFrame {...frame}>
    {choices.map(({ label, onChoose }) => (
      <Button key={label} size="sm" variant="outline" onClick={onChoose}>
        {label}
      </Button>
    ))}
  </QuestionFrame>
);
