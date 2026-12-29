import { Settings } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { common } from "@/shared/i18n/en/common";
import { Button } from "@/shared/ui/button";
import { LuddyMark } from "@/shared/ui/luddy-mark";
import { SkipLink } from "@/shared/ui/skip-link";
import { openApp } from "./open-app";

/** The header and the content of the side panel. It keeps its left edge at every width. */
export function PanelLayout({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  /** Past the tabs, if there are any. */
  const skip = () => {
    const view = main.current?.querySelector<HTMLElement>("[role=tabpanel]");
    (view ?? main.current)?.focus();
  };
  return (
    <div className="@container min-h-screen">
      <SkipLink onSkip={skip} />
      <header className="flex items-center justify-between gap-2 border-b border-border py-2 pr-2 pl-4">
        <div className="flex items-center gap-2">
          <LuddyMark />
          <h1 className="text-base font-semibold">{common.productName}</h1>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={common.app.settings}
          onClick={() => openApp()}
        >
          <Settings aria-hidden="true" strokeWidth={1.75} />
        </Button>
      </header>
      <main ref={main} id="main" tabIndex={-1} className="max-w-reading p-4 outline-none">
        {children}
      </main>
    </div>
  );
}
