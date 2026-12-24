import { useEffect, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { research as text } from "@/shared/i18n/en/research";
import { Button } from "@/shared/ui/button";

const COPIED_MS = 4_000;

function select(element: HTMLElement | null) {
  if (element) document.getSelection()?.selectAllChildren(element);
}

/** A search that the user can do. Nothing is sent from here. */
export function CopyQuery({ label, query }: { label: string; query: string }) {
  const shown = useRef<HTMLParagraphElement>(null);
  // An object, so that copying twice starts the time again.
  const [result, setResult] = useState<Readonly<{ hasWorked: boolean }> | null>(null);
  useEffect(() => {
    if (!result?.hasWorked) return;
    const timer = setTimeout(() => setResult(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(query);
      setResult({ hasWorked: true });
    } catch {
      // Chrome or the browser's policy refused. The user can still copy by hand.
      select(shown.current);
      setResult({ hasWorked: false });
    }
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <p className="text-sm font-medium">{label}</p>
      <p ref={shown} dir="auto" className="w-full text-sm wrap-anywhere">
        {query}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          {text.buttons.copyQuery}
        </Button>
        <p role="status" className="text-sm empty:sr-only">
          {result && (result.hasWorked ? common.copied : common.copyFailed)}
        </p>
      </div>
    </div>
  );
}
