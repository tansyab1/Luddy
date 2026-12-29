import { useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { Button } from "./button";

type CommandBlockProps = Readonly<{
  /** Names the text for the button: "Copy (label)". */
  label: string;
  command: string;
}>;

/** A text to put into another program. It wraps, and it can be selected without the button. */
export function CommandBlock({ label, command }: CommandBlockProps) {
  const text = useRef<HTMLElement>(null);
  const [result, setResult] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setResult(common.copied);
    } catch {
      if (text.current) window.getSelection()?.selectAllChildren(text.current);
      setResult(common.copyFailed);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2 rounded-md border bg-muted py-2 pr-2 pl-3">
        <pre className="min-w-0 flex-1 self-center text-sm wrap-anywhere whitespace-pre-wrap">
          <code ref={text} className="font-mono">
            {command}
          </code>
        </pre>
        <Button size="sm" variant="outline" className="shrink-0" onClick={() => void copy()}>
          {common.buttons.copy} <span className="sr-only">{label}</span>
        </Button>
      </div>
      <p role="status" className="text-sm empty:hidden">
        {result}
      </p>
    </div>
  );
}
