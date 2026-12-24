import { Check } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { SENT_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { Accordion } from "@/shared/ui/accordion";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { Textarea } from "@/shared/ui/textarea";
import type { ShownDraft } from "./use-draft-work";

const COPIED_MS = 4_000;

/** `panel`: Copy is the main action. `page`: the comment box is beside the drafts. */
type Surface = "panel" | "page";

function useCopy(field: RefObject<HTMLTextAreaElement | null>, onCopied: () => void) {
  // An object, so that copying twice starts the time again.
  const [result, setResult] = useState<Readonly<{ status: "copied" | "failed" }> | null>(null);
  useEffect(() => {
    if (result?.status !== "copied") return;
    const timer = setTimeout(() => setResult(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Chrome or the browser's policy refused. The user can still copy by hand (AC-009c).
      field.current?.focus();
      field.current?.select();
      setResult({ status: "failed" });
      return;
    }
    setResult({ status: "copied" });
    onCopied();
  };
  return { status: result?.status ?? null, copy, reset: () => setResult(null) };
}

type OpenDraftProps = Readonly<{
  draft: ShownDraft;
  surface: Surface;
  onEdit: (text: string) => void;
  onCopied: () => void;
}>;

/** What stands in an open row. A model wrote the text, so it is only ever shown as text. */
const OpenDraft = ({ draft, surface, onEdit, onCopied }: OpenDraftProps) => {
  const field = useRef<HTMLTextAreaElement>(null);
  const { status, copy, reset } = useCopy(field, onCopied);
  const text = draft.editedText ?? draft.text;
  const errorId = `copy-failed-${draft.draftId}`;
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        ref={field}
        variant="draft"
        aria-label={drafting.draftName({ angle: drafting.angles[draft.angle] })}
        aria-describedby={status === "failed" ? errorId : undefined}
        maxLength={SENT_TEXT_MAX_CHARS}
        value={text}
        onChange={(event) => {
          onEdit(event.target.value);
          if (status === "failed") reset();
        }}
      />
      {status === "failed" && (
        <FieldError id={errorId} isAlert>
          {drafting.copyFailed}
        </FieldError>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          variant={surface === "panel" ? "default" : "outline"}
          disabled={text.trim() === ""}
          onClick={() => void copy(text)}
        >
          {common.buttons.copy}
        </Button>
        <p role="status" className="flex min-w-0 items-center gap-1.5 text-sm">
          {status === "copied" && (
            <>
              <Check
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-4 shrink-0 text-success"
              />
              <span className="min-w-0">{drafting.copied[surface]}</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
};

type DraftLedgerProps = Readonly<{
  surface: Surface;
  drafts: readonly ShownDraft[];
  onEdit: (draftId: string, text: string) => void;
  onCopied: () => void;
}>;

/** Three drafts, of which one is open. Give it the ID of the set as `key`. */
export function DraftLedger({ surface, drafts, onEdit, onCopied }: DraftLedgerProps) {
  const [openId, setOpenId] = useState(drafts[0]?.draftId ?? "");
  const items = drafts.map((draft) => ({
    value: draft.draftId,
    label: drafting.angles[draft.angle],
    preview: draft.editedText ?? draft.text,
    content: (
      <OpenDraft
        draft={draft}
        surface={surface}
        onEdit={(text) => onEdit(draft.draftId, text)}
        onCopied={onCopied}
      />
    ),
  }));
  return (
    <div className="flex flex-col gap-3">
      <Accordion items={items} value={openId} onValueChange={setOpenId} headingLevel={3} />
      <p className="text-xs text-muted-foreground">{common.neverPosts}</p>
    </div>
  );
}
