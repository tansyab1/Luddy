import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { useFieldControl } from "./field";
import { controlClasses } from "./input";

type CommonProps = Omit<ComponentProps<"textarea">, "aria-disabled" | "aria-busy" | "dir"> & {
  /** Luddy is working on the text: it stays readable, and typing waits. */
  isBusy?: boolean;
};
type TextareaProps =
  | (CommonProps & { variant?: "default" })
  /** Grows with its text, so the text must be known here. */
  | (CommonProps & { variant: "draft"; value: string });

/**
 * Several lines of text, in the direction of the text itself.
 *
 * Chrome writes what a user typed in a tab to its profile, unencrypted, to restore the tab later. It
 * leaves out only the fields of a form with `autocomplete="off"`; for a text area the attribute on
 * the field itself does nothing. So each one has a form of its own, which sends nothing.
 */
export function Textarea({ variant = "default", ...props }: TextareaProps) {
  const { className, disabled, readOnly, isBusy = false, ...rest } = props;
  const links = useFieldControl({ ...rest, disabled });
  const isDraft = variant === "draft";
  const textarea = (
    <form autoComplete="off" className="contents">
      <textarea
        data-slot="textarea"
        {...rest}
        {...links}
        dir="auto"
        aria-busy={isBusy || undefined}
        readOnly={readOnly || isBusy || links["aria-disabled"]}
        className={cn(
          controlClasses,
          "py-2 aria-busy:cursor-progress",
          isDraft
            ? "col-start-1 row-start-1 max-h-draft-max-height min-h-draft-min-height resize-none overflow-y-auto"
            : "min-h-draft-min-height resize-y",
          className,
        )}
      />
    </form>
  );
  if (!isDraft) return textarea;
  // Chrome 116 has no `field-sizing`. A hidden copy in the same grid cell sets the height instead.
  // The space gives a line break at the end its own line.
  return (
    <div className="grid">
      <div
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 max-h-draft-max-height min-h-draft-min-height overflow-hidden border px-3 py-2 text-base wrap-break-word whitespace-pre-wrap"
      >
        {`${rest.value as string} `}
      </div>
      {textarea}
    </div>
  );
}
