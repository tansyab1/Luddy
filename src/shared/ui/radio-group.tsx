import { cva } from "class-variance-authority";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { type ComponentProps, Fragment, type ReactNode, useId } from "react";
import { cn } from "@/shared/lib/cn";
import { useFieldControl } from "./field";

type RadioOption = Readonly<{
  value: string;
  title: ReactNode;
  description?: ReactNode;
  /** The option stays reachable. Say in the description why it cannot be chosen. */
  isDisabled?: boolean;
  /** Stands above this option, for it and the ones that follow. */
  heading?: string;
}>;
type RadioVariant = "default" | "choice";

const optionVariants = cva(
  "flex min-h-6 items-start gap-3 text-foreground not-has-aria-disabled:cursor-pointer has-aria-disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        default: "text-sm",
        choice:
          "rounded-md border border-input bg-background p-4 text-base transition-colors duration-fast ease-standard not-has-aria-disabled:hover:bg-accent has-aria-checked:border-primary has-aria-checked:bg-accent has-aria-invalid:border-danger motion-reduce:transition-none",
      },
    },
  },
);

const Option = ({
  option,
  variant,
  isInvalid,
  isGroupDisabled,
}: {
  option: RadioOption;
  variant: RadioVariant;
  isInvalid: boolean;
  isGroupDisabled: boolean;
}) => {
  const id = useId();
  const [titleId, descriptionId] = [`${id}-title`, `${id}-description`];
  const isFramed = variant === "choice";
  const isDisabled = isGroupDisabled || option.isDisabled === true;
  return (
    <label className={optionVariants({ variant })}>
      <RadioGroupPrimitive.Item
        value={option.value}
        aria-labelledby={titleId}
        aria-describedby={option.description ? descriptionId : undefined}
        aria-disabled={isDisabled || undefined}
        aria-invalid={isInvalid || undefined}
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-input bg-background outline-ring focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid aria-checked:border-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-danger"
        // Radix would take a disabled item out of the keyboard's reach. This stops the choice only.
        onClick={(event) => {
          if (isDisabled) event.preventDefault();
        }}
      >
        {/* All border: with forced colours a browser drops backgrounds, but never borders. */}
        <RadioGroupPrimitive.Indicator className="size-2.5 rounded-full border-5 border-primary" />
      </RadioGroupPrimitive.Item>
      <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
        <span id={titleId} className={cn(isFramed && "font-medium", isDisabled && "opacity-50")}>
          {option.title}
        </span>
        {option.description && (
          <span id={descriptionId} className="text-sm text-muted-foreground">
            {option.description}
          </span>
        )}
      </span>
    </label>
  );
};

type RadioGroupProps = Omit<
  ComponentProps<typeof RadioGroupPrimitive.Root>,
  "value" | "defaultValue" | "children" | "asChild"
> &
  Readonly<{
    /** `choice` gives each option its own frame, for options that need a comparison. */
    variant?: RadioVariant;
    options: readonly RadioOption[];
    /** Empty while nothing is chosen. Luddy never chooses first. */
    value: string;
    onValueChange: (value: string) => void;
  }>;

/** One choice from two to five options. Name it with `Field isGroup`, or with `aria-label`. */
export function RadioGroup(props: RadioGroupProps) {
  const { variant = "default", options, disabled, className, ...rest } = props;
  const links = useFieldControl({ ...rest, disabled });
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      {...rest}
      {...links}
      className={cn("flex flex-col gap-3", className)}
    >
      {options.map((option) => (
        <Fragment key={option.value}>
          {option.heading && (
            <p className="text-sm font-medium text-muted-foreground not-first:mt-3">
              {option.heading}
            </p>
          )}
          <Option
            option={option}
            variant={variant}
            isInvalid={Boolean(links["aria-invalid"])}
            isGroupDisabled={Boolean(links["aria-disabled"])}
          />
        </Fragment>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
