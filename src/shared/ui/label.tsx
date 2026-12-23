import { Label as LabelPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

/** The visible name of one control. `Field` adds it by itself. */
export const Label = ({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) => (
  <LabelPrimitive.Root
    data-slot="label"
    {...props}
    className={cn("text-sm font-medium wrap-anywhere text-foreground", className)}
  />
);
