import { ChevronDown } from "lucide-react";
import { Accordion as AccordionPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Skeleton } from "./skeleton";

type LedgerRow = Readonly<{
  value: string;
  label: string;
  /** The start of the content. Two lines of it are shown while the row is closed. */
  preview: string;
  content: ReactNode;
}>;

type AccordionProps = Readonly<{
  items: readonly LedgerRow[];
  /** The open row, or an empty text. */
  value: string;
  onValueChange: (value: string) => void;
  /** One below the heading that stands above the ledger. */
  headingLevel: 2 | 3 | 4;
  className?: string;
}>;

/** Place in the list, for the eye only. A wider container gets the wider margin column. */
const MarginNumber = ({ children }: { children: number }) => (
  <span
    aria-hidden="true"
    className="w-margin-column-width-compact shrink-0 py-2 text-sm text-muted-foreground tabular-nums @regular:w-margin-column-width"
  >
    {children}
  </span>
);

type RowProps = Readonly<{
  row: LedgerRow;
  number: number;
  isOpen: boolean;
  headingLevel: AccordionProps["headingLevel"];
}>;

const ROW_CLASSES =
  "relative flex border-b border-b-hairline py-2 first:border-t first:border-t-hairline";

const Row = ({ row, number, isOpen, headingLevel }: RowProps) => {
  const Heading = `h${headingLevel}` as const;
  return (
    <AccordionPrimitive.Item value={row.value} className={ROW_CLASSES}>
      <MarginNumber>{number}</MarginNumber>
      <div className="min-w-0 flex-1">
        <AccordionPrimitive.Header asChild>
          <Heading>
            <AccordionPrimitive.Trigger
              // The area behind `after` makes the preview of a closed row part of the target.
              className="group/trigger flex min-h-control-md w-full cursor-pointer items-center justify-between gap-2 rounded-sm text-left text-sm font-semibold text-foreground outline-ring hover:text-primary focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid not-aria-expanded:after:absolute not-aria-expanded:after:inset-0"
            >
              <span className="min-w-0 wrap-anywhere">{row.label}</span>
              <ChevronDown
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-4 shrink-0 text-muted-foreground group-aria-expanded/trigger:rotate-180"
              />
            </AccordionPrimitive.Trigger>
          </Heading>
        </AccordionPrimitive.Header>
        {!isOpen && (
          <p dir="auto" className="my-1 line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
            {row.preview}
          </p>
        )}
        {/* The height changes at once; only the content fades in. */}
        <AccordionPrimitive.Content className="pt-1 pb-2 transition-opacity duration-normal ease-out-expo motion-reduce:transition-none starting:opacity-0">
          {row.content}
        </AccordionPrimitive.Content>
      </div>
    </AccordionPrimitive.Item>
  );
};

/**
 * The ledger: numbered rows with hairlines, of which one can be open. Not for hiding a disclosure
 * or a source. It uses no portal, so it also works inside LinkedIn's page.
 */
export const Accordion = ({ items, headingLevel, className, ...props }: AccordionProps) => (
  <AccordionPrimitive.Root
    data-slot="accordion"
    {...props}
    type="single"
    collapsible
    className={cn("@container", className)}
  >
    {items.map((row, index) => (
      <Row
        key={row.value}
        row={row}
        number={index + 1}
        isOpen={props.value === row.value}
        headingLevel={headingLevel}
      />
    ))}
  </AccordionPrimitive.Root>
);

/** The ledger while its texts are on their way: the real labels, each above a place for its text. */
export const LedgerPlaceholder = ({ labels }: { labels: readonly string[] }) => (
  <ol className="@container">
    {labels.map((label, index) => (
      <li key={label} className={ROW_CLASSES}>
        <MarginNumber>{index + 1}</MarginNumber>
        <div className="min-w-0 flex-1 pb-2">
          <p className="flex min-h-control-md items-center text-sm font-semibold">{label}</p>
          <Skeleton lines={2} />
        </div>
      </li>
    ))}
  </ol>
);
