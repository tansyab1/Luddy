import { TriangleAlert } from "lucide-react";
import { drafting } from "@/shared/i18n/en/drafting";
import type { ReactNode } from "react";
import type { Gap } from "@/shared/lib/gaps";
import { Button } from "./button";

type FillInNoticeProps = Readonly<{
  /** The field of the draft refers to the text with this ID. */
  id: string;
  text: string;
  gaps: readonly [Gap, ...Gap[]];
  /** Selects the first gap in the field. */
  onGo: () => void;
}>;

const Notice = ({ children }: { children: ReactNode }) => (
  <div className="flex gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-foreground">
    <TriangleAlert
      aria-hidden="true"
      strokeWidth={1.75}
      className="mt-0.5 size-4 shrink-0 text-warning"
    />
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">{children}</div>
  </div>
);

/** Points to a personal detail that only the user knows (FR-5). */
export const FillInNotice = ({ id, text, gaps, onGo }: FillInNoticeProps) => (
  <Notice>
    <p id={id} className="min-w-0 wrap-anywhere">
      {drafting.gap.notice({
        gap: text.slice(gaps[0].start, gaps[0].end),
        count: gaps.length,
      })}
    </p>
    <Button variant="link" size="sm" className="px-0" onClick={onGo}>
      {drafting.buttons.goToGap}
    </Button>
  </Notice>
);

/** The model has copied from a writing sample, which was only meant to show how the user writes. */
export const SampleNotice = ({ id }: Pick<FillInNoticeProps, "id">) => (
  <Notice>
    <p id={id} className="min-w-0">
      {drafting.quotesSample}
    </p>
  </Notice>
);
