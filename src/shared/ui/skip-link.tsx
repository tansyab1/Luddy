import type { MouseEvent } from "react";
import { common } from "@/shared/i18n/en/common";

/** The first stop of the keyboard. The part of the address after `#` is the page, so it stays. */
export function SkipLink({ onSkip }: { onSkip: () => void }) {
  const skip = (event: MouseEvent) => {
    event.preventDefault();
    onSkip();
  };
  return (
    <a
      href="#main"
      onClick={skip}
      className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground outline-ring focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid"
    >
      {common.app.skipToContent}
    </a>
  );
}
