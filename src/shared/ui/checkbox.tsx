import { Check } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/shared/lib/cn";

type CheckboxProps = Omit<
  ComponentProps<typeof CheckboxPrimitive.Root>,
  "children" | "asChild" | "aria-disabled"
> &
  Readonly<{
    /** The label. All of it is the target. */
    children: ReactNode;
  }>;

/** A switchable item in a list. While disabled it can still be reached with the keyboard. */
export function Checkbox({ children, className, disabled = false, ...props }: CheckboxProps) {
  const labelId = useId();
  return (
    <label
      className={cn(
        "flex min-h-6 items-start gap-3 text-sm text-foreground not-has-aria-disabled:cursor-pointer has-aria-disabled:cursor-not-allowed",
        className,
      )}
    >
      <CheckboxPrimitive.Root
        data-slot="checkbox"
        aria-labelledby={labelId}
        {...props}
        aria-disabled={disabled || undefined}
        className="mt-px grid size-5 shrink-0 place-items-center rounded-sm border border-input bg-background text-primary-foreground outline-ring transition-colors duration-fast ease-standard focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid aria-checked:border-primary aria-checked:bg-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-danger motion-reduce:transition-none"
        // Radix would take a disabled box out of the keyboard's reach. This stops the switch only.
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        <CheckboxPrimitive.Indicator>
          <Check aria-hidden="true" strokeWidth={2.5} className="size-4" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span id={labelId} className={cn("min-w-0 wrap-anywhere", disabled && "opacity-50")}>
        {children}
      </span>
    </label>
  );
}
