import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

const badgeVariants = cva(
  "inline-flex w-fit items-center gap-1 rounded-sm border px-2 text-sm text-foreground",
  {
    variants: {
      variant: {
        outline: "border-input",
        /** The selected provider. Weight and a dark edge mark it, not a colour alone. */
        active: "border-foreground font-semibold",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

/** A short fact of one to three words. Not for verdicts. */
export const Badge = ({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) => (
  <span {...props} className={cn(badgeVariants({ variant }), className)} />
);
