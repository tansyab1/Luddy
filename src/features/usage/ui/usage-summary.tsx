import { useEffect, useRef, useState } from "react";
import { usage as text } from "@/shared/i18n/en/usage";
import type { StoredData } from "@/shared/messaging/contracts";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { CommandBlock } from "@/shared/ui/command-block";
import { summaryOf } from "../domain/summary";
import { saveText } from "./save-text";

const FILE_NAME = "luddy-usage-summary.json";

/** `summary` is both what is shown and what is saved, so the two cannot differ (AC-026a). */
function Preview({ summary }: Readonly<{ summary: string }>) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<"none" | "saving" | "failed">("none");
  // The button that opened the preview is gone, so the focus goes to what took its place.
  useEffect(() => heading.current?.focus(), []);
  return (
    <>
      <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
        {text.previewTitle}
      </h3>
      <CommandBlock label={text.previewName} command={summary} />
      <Button
        className="self-start"
        onClick={() => setResult(saveText(FILE_NAME, summary) ? "saving" : "failed")}
      >
        {text.buttons.save}
      </Button>
      {result === "failed" && <Alert variant="danger">{text.notSaved}</Alert>}
      <p role="status" className="text-sm empty:sr-only">
        {result === "saving" && text.saving}
      </p>
    </>
  );
}

function Summary({ data }: Readonly<{ data: StoredData }>) {
  const [isOpen, setIsOpen] = useState(false);
  if (data.damaged.includes("usage")) return <p>{text.damaged}</p>;
  const summary = summaryOf(data);
  if (summary === null) return <p>{text.empty}</p>;
  return (
    <>
      <p>{text.about}</p>
      {isOpen ? (
        <Preview summary={summary} />
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setIsOpen(true)}>
          {text.buttons.preview}
        </Button>
      )}
    </>
  );
}

/** FR-26: see the counts as a file, then save it. */
export function UsageSummary({ data }: Readonly<{ data: StoredData }>) {
  return (
    <section data-section="usage-summary" className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{text.title}</h2>
      <Summary data={data} />
    </section>
  );
}
