import { type RefObject, useId } from "react";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { inPage } from "@/shared/i18n/en/in-page";
import { mode as text } from "@/shared/i18n/en/mode";
import { FieldError } from "@/shared/ui/field";
import { RadioGroup } from "@/shared/ui/radio-group";

export type Mode = "in-page" | "side-panel";

const OPTIONS = () => [
  ...(HAS_IN_PAGE ? [{ value: "in-page", ...inPage.mode }] : []),
  { value: "side-panel", ...text.sidePanel },
];

type ModeChoiceProps = Readonly<{
  groupRef: RefObject<HTMLDivElement | null>;
  /** Empty: nothing is chosen, and Luddy chooses neither. */
  mode: Mode | "";
  onChoose: (mode: Mode) => void;
  /** The user went on without a choice. */
  isMissing: boolean;
  isBusy: boolean;
}> &
  Readonly<{ label: string } | { labelledBy: string }>;

/** The two ways to use Luddy, with what they mean (OB2 and ST4). */
export function ModeChoice(props: ModeChoiceProps) {
  const { groupRef, mode, onChoose, isMissing, isBusy } = props;
  const errorId = useId();
  const options = OPTIONS();
  const name =
    "label" in props ? { "aria-label": props.label } : { "aria-labelledby": props.labelledBy };
  return (
    <div className="flex w-full flex-col gap-2">
      <RadioGroup
        ref={groupRef}
        variant="choice"
        className={options.length > 1 ? "md:grid md:grid-cols-2" : ""}
        options={options}
        value={mode}
        disabled={isBusy}
        onValueChange={(value) => onChoose(value as Mode)}
        {...name}
        aria-describedby={isMissing ? errorId : undefined}
        aria-invalid={isMissing || undefined}
      />
      {isMissing && (
        <FieldError id={errorId} isAlert>
          {text.choiceMissing}
        </FieldError>
      )}
    </div>
  );
}

/** Puts the focus on the option in use, or on the first one. */
export const focusChoice = (group: HTMLDivElement | null) => {
  const checked = group?.querySelector<HTMLElement>("[role=radio][aria-checked=true]");
  (checked ?? group?.querySelector<HTMLElement>("[role=radio]"))?.focus();
};
