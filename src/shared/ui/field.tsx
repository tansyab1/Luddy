import { cva } from "class-variance-authority";
import { CircleAlert } from "lucide-react";
import { type AriaAttributes, createContext, type ReactNode, use, useId } from "react";
import { common } from "@/shared/i18n/en/common";
import { cn } from "@/shared/lib/cn";
import { Label } from "./label";

type FieldLinks = Readonly<{
  controlId: string;
  labelId: string;
  /** Set for a group of choices, which a `<label>` cannot name. */
  groupLabelId: string | undefined;
  describedBy: string | undefined;
  isInvalid: boolean;
  isDisabled: boolean;
}>;

const FieldContext = createContext<FieldLinks | null>(null);

/** The label of the field around a control, for a second control that belongs to it. */
export const useFieldLabelId = () => use(FieldContext)?.labelId;

type ControlProps = Readonly<{
  id?: string | undefined;
  disabled?: boolean | undefined;
  "aria-labelledby"?: string | undefined;
  "aria-describedby"?: string | undefined;
  "aria-invalid"?: AriaAttributes["aria-invalid"];
}>;

/** Connects a control with the label, help and error of the field around it, if there is one. */
export function useFieldControl(props: ControlProps) {
  const field = use(FieldContext);
  const describedBy = [props["aria-describedby"], field?.describedBy].filter(Boolean).join(" ");
  return {
    id: props.id ?? field?.controlId,
    "aria-labelledby": props["aria-labelledby"] ?? field?.groupLabelId,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": props["aria-invalid"] ?? (field?.isInvalid || undefined),
    "aria-disabled": props.disabled || field?.isDisabled || undefined,
  };
}

const fieldVariants = cva("flex gap-2", {
  variants: {
    orientation: {
      vertical: "flex-col",
      /** Beside each other while there is room, below each other in a narrow panel. */
      horizontal: "flex-wrap items-start gap-x-6 *:flex-1 *:basis-48",
    },
  },
});

type FieldProps = Readonly<{
  label: ReactNode;
  /** Help. It is read before the control. */
  description?: ReactNode;
  /** What is wrong and how to fix it. */
  error?: ReactNode;
  /** Announces the error at once. Only for one that appears after submitting. */
  isSubmitError?: boolean;
  isOptional?: boolean;
  /** Say in the description why. */
  isDisabled?: boolean;
  /** For a `RadioGroup`: the label names the whole group. */
  isGroup?: boolean;
  orientation?: "vertical" | "horizontal";
  /** One control. It finds its label, help and error by itself. */
  children: ReactNode;
  className?: string;
}>;

/** For a control that has no `Field` around it. Link it with `aria-describedby`. */
export const FieldError = ({
  id,
  isAlert,
  children,
}: {
  id: string;
  isAlert: boolean;
  children: ReactNode;
}) => (
  <div className="flex gap-2 text-sm text-danger">
    <CircleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
    <p id={id} role={isAlert ? "alert" : undefined} className="min-w-0 wrap-anywhere">
      {children}
    </p>
  </div>
);

type FieldTextProps = Pick<FieldProps, "label" | "description" | "isOptional" | "isGroup"> &
  Readonly<{ controlId: string; labelId: string; helpId: string }>;

/** The label, and the help below it. */
const FieldText = (props: FieldTextProps) => {
  const { label, description, isOptional, isGroup, controlId, labelId, helpId } = props;
  const name = (
    <>
      {label} {isOptional && <span className="font-regular">{common.optional}</span>}
    </>
  );
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      {isGroup ? (
        <p id={labelId} className="text-sm font-medium wrap-anywhere text-foreground">
          {name}
        </p>
      ) : (
        <Label id={labelId} htmlFor={controlId}>
          {name}
        </Label>
      )}
      {description && (
        <div id={helpId} className="text-sm wrap-anywhere text-muted-foreground">
          {description}
        </div>
      )}
    </div>
  );
};

/** A control with its label above it, its help before it and its error after it. */
export function Field(props: FieldProps) {
  const { description, error, isSubmitError = false, isDisabled = false } = props;
  const { isGroup = false, orientation = "vertical", children, className } = props;
  const id = useId();
  const ids = { controlId: `${id}-control`, labelId: `${id}-label`, helpId: `${id}-help` };
  const errorId = `${id}-error`;
  const isInvalid = Boolean(error);
  const describedBy = [description && ids.helpId, isInvalid && errorId].filter(Boolean).join(" ");
  const links: FieldLinks = {
    controlId: ids.controlId,
    labelId: ids.labelId,
    groupLabelId: isGroup ? ids.labelId : undefined,
    describedBy: describedBy || undefined,
    isInvalid,
    isDisabled,
  };
  return (
    <FieldContext value={links}>
      <div
        data-slot="field"
        data-invalid={isInvalid || undefined}
        data-disabled={isDisabled || undefined}
        className={cn(fieldVariants({ orientation }), className)}
      >
        <FieldText {...props} {...ids} />
        <div className="flex min-w-0 flex-col gap-2">
          {children}
          {isInvalid && (
            <FieldError id={errorId} isAlert={isSubmitError}>
              {error}
            </FieldError>
          )}
        </div>
      </div>
    </FieldContext>
  );
}
