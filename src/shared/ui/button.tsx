import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, MouseEvent } from "react";
import { cn } from "@/shared/lib/cn";

const buttonVariants = cva(
  "relative inline-flex max-w-full items-center justify-center gap-2 rounded-md border border-transparent py-1 text-center text-sm font-medium outline-ring wrap-anywhere transition-colors duration-fast ease-standard select-none focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-busy:cursor-progress motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground not-aria-disabled:hover:bg-primary-hover not-aria-disabled:active:bg-primary-hover",
        outline:
          "border-input bg-background text-foreground not-aria-disabled:hover:bg-accent not-aria-disabled:hover:text-accent-foreground not-aria-disabled:active:bg-accent not-aria-disabled:active:text-accent-foreground",
        ghost:
          "text-foreground not-aria-disabled:hover:bg-accent not-aria-disabled:hover:text-accent-foreground not-aria-disabled:active:bg-accent not-aria-disabled:active:text-accent-foreground",
        destructive:
          "bg-destructive text-destructive-foreground not-aria-disabled:hover:bg-destructive-hover not-aria-disabled:active:bg-destructive-hover",
        link: "text-primary underline underline-offset-4 not-aria-disabled:hover:text-primary-hover not-aria-disabled:active:text-primary-hover",
      },
      size: {
        sm: "min-h-control-sm px-3",
        default: "min-h-control-md px-4",
        lg: "min-h-control-lg px-6",
        icon: "size-control-sm p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type ButtonProps = Omit<ComponentProps<"button">, "aria-disabled" | "aria-busy"> &
  VariantProps<typeof buttonVariants> & {
    /** Work has started: the label and the width stay, and another press does nothing. */
    isLoading?: boolean;
  };

/** The bar that shows work. It lies over the button's lower edge, so the width does not change. */
const ProgressMark = () => (
  <span
    aria-hidden="true"
    className="absolute inset-x-2 bottom-0.5 h-0.5 overflow-hidden rounded-full"
  >
    <span className="block h-full w-1/3 animate-progress rounded-full bg-current motion-reduce:w-full motion-reduce:animate-none" />
  </span>
);

/**
 * An action. With the size `icon` it needs an `aria-label`. A disabled button can still be reached
 * with the keyboard, so that the reason beside it can be found: use `aria-describedby` for that.
 */
export function Button({
  className,
  variant,
  size,
  isLoading = false,
  disabled = false,
  type = "button",
  onClick,
  children,
  ...props
}: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled || isLoading) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      {...props}
      type={type}
      aria-disabled={disabled || undefined}
      aria-busy={isLoading || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      onClick={handleClick}
    >
      {children}
      {isLoading && <ProgressMark />}
    </button>
  );
}
