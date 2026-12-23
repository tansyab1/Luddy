import { CircleDashed, Cloud, Laptop } from "lucide-react";
import { common } from "@/shared/i18n/en/common";
import { Button } from "./button";

const ICON_STROKE = 1.75;
const ICONS = { cloud: Cloud, device: Laptop, unset: CircleDashed };

type DestinationLineProps = Readonly<{
  /** The button that sends refers to this ID with `aria-describedby`. */
  id: string;
  /** One line of `features/providers/domain/destination.ts`, for drafts or for research. */
  line: Readonly<{ text: string; icons: readonly (keyof typeof ICONS)[] }>;
  /** Opens the settings that decide the destination. */
  onChange?: () => void;
}>;

/**
 * Where the text goes, directly above the button that sends it (FR-20). The words carry the meaning.
 * Keep it mounted when the line changes, so that the change is announced.
 */
export function DestinationLine({ id, line, onChange }: DestinationLineProps) {
  return (
    <div className="flex gap-2 text-sm text-foreground">
      <span className="flex h-5 shrink-0 items-center gap-1 text-muted-foreground">
        {line.icons.map((name) => {
          const Icon = ICONS[name];
          return (
            <Icon key={name} aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4" />
          );
        })}
      </span>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-2">
        <p id={id} aria-live="polite" aria-atomic="true" className="min-w-0 wrap-anywhere">
          {line.text}
        </p>
        {onChange && (
          // The margins keep the taller button from moving the text away from its icon.
          <Button
            variant="link"
            size="sm"
            aria-describedby={id}
            onClick={onChange}
            className="-my-1.5 px-0"
          >
            {common.buttons.change}
          </Button>
        )}
      </div>
    </div>
  );
}
