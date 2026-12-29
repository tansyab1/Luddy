import { common } from "@/shared/i18n/en/common";
import { cn } from "@/shared/lib/cn";

type StepHeaderProps = Readonly<{
  /** Counted from 1. */
  step: number;
  total: number;
  title: string;
  /** The larger size of the first step. */
  isDisplay?: boolean;
  /** For a choice that the title asks for. */
  titleId?: string;
}>;

/**
 * The title of a setup step. The step stands in the margin beside it where there is room, and above
 * it where there is none. The strokes repeat what the text says.
 */
export function StepHeader(props: StepHeaderProps) {
  const { step, total, title, isDisplay = false, titleId } = props;
  return (
    <div className="mb-8 flex flex-col gap-3">
      <div className="flex items-center gap-3 lg:absolute lg:right-full lg:mr-6 lg:flex-col lg:items-end lg:gap-2 lg:pt-2">
        <p className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
          {common.app.step({ step, total })}
        </p>
        <div aria-hidden="true" className="flex gap-1">
          {Array.from({ length: total }, (_, index) => (
            <span
              key={index}
              className={cn("h-0.5 w-4", index < step ? "bg-primary" : "bg-border")}
            />
          ))}
        </div>
      </div>
      <h1
        id={titleId}
        tabIndex={-1}
        className={cn(
          "font-semibold text-balance outline-none",
          isDisplay ? "text-display" : "text-2xl",
        )}
      >
        {title}
      </h1>
    </div>
  );
}
