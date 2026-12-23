import { Tabs as TabsPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

type TabItem = Readonly<{ value: string; label: string; content: ReactNode }>;

type TabsProps = Readonly<{
  items: readonly TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  /** What the tabs choose between. */
  "aria-label": string;
  className?: string;
}>;

/**
 * Two or three views of one place. Arrow keys only move the focus, and Enter or Space shows the
 * tab, so nobody loses a view by moving past it.
 */
export const Tabs = ({ items, className, "aria-label": name, ...props }: TabsProps) => (
  <TabsPrimitive.Root
    data-slot="tabs"
    {...props}
    activationMode="manual"
    className={cn("flex flex-col gap-4", className)}
  >
    <TabsPrimitive.List aria-label={name} className="flex border-b">
      {items.map(({ value, label }) => (
        <TabsPrimitive.Trigger
          key={value}
          value={value}
          // The fixed width keeps the next tab in its place when the weight changes.
          className="-mb-px min-h-10 min-w-24 cursor-pointer border-b-2 border-transparent px-3 text-sm text-muted-foreground outline-ring transition-colors duration-fast ease-standard hover:text-foreground focus-visible:outline-focus focus-visible:-outline-offset-2 focus-visible:outline-solid aria-selected:border-primary aria-selected:font-semibold aria-selected:text-foreground motion-reduce:transition-none"
        >
          {label}
        </TabsPrimitive.Trigger>
      ))}
    </TabsPrimitive.List>
    {items.map(({ value, content }) => (
      <TabsPrimitive.Content
        key={value}
        value={value}
        className="outline-ring focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {content}
      </TabsPrimitive.Content>
    ))}
  </TabsPrimitive.Root>
);
