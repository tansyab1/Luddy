import { type ComponentProps, useId, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { cn } from "@/shared/lib/cn";
import { Button } from "./button";
import { useFieldControl, useFieldLabelId } from "./field";

/** The look that Input, Textarea and Select share. */
export const controlClasses = cn(
  "w-full min-w-0 rounded-md border border-input bg-background px-3 text-base text-foreground outline-ring transition-colors duration-fast ease-standard placeholder:text-muted-foreground not-aria-disabled:hover:border-muted-foreground focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-danger aria-invalid:not-aria-disabled:hover:border-danger motion-reduce:transition-none",
);

type InputProps = Omit<ComponentProps<"input">, "aria-disabled"> & {
  /** `secret` is for keys: hidden at first, with a button to show it. */
  variant?: "default" | "secret";
};

/**
 * One line of text. While disabled it can still be reached with the keyboard, so that the reason
 * beside it can be found.
 *
 * `autocomplete="off"` keeps Chrome from writing the text to its profile, unencrypted, to restore the
 * tab later. That includes a key while it is shown.
 */
export function Input({ variant = "default", ...props }: InputProps) {
  return variant === "secret" ? <SecretInput {...props} /> : <PlainInput {...props} />;
}

function PlainInput({ className, disabled, readOnly, ...props }: Omit<InputProps, "variant">) {
  const links = useFieldControl({ ...props, disabled });
  return (
    <input
      data-slot="input"
      autoComplete="off"
      {...props}
      {...links}
      readOnly={readOnly || links["aria-disabled"]}
      className={cn(controlClasses, "h-control-md", className)}
    />
  );
}

/** Keeps the value away from spelling services, also while it is shown. */
function SecretInput({ className, ...props }: Omit<InputProps, "variant">) {
  const [isShown, setIsShown] = useState(false);
  const buttonId = useId();
  const labelId = useFieldLabelId();
  return (
    <div className="flex items-center gap-2">
      <PlainInput
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        {...props}
        type={isShown ? "text" : "password"}
        className={className}
      />
      <Button
        id={buttonId}
        variant="outline"
        aria-labelledby={labelId ? `${buttonId} ${labelId}` : undefined}
        className="shrink-0"
        onClick={() => setIsShown(!isShown)}
      >
        {isShown ? common.buttons.hide : common.buttons.show}
      </Button>
    </div>
  );
}
