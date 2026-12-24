import { useEffect, useRef, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { voice as text } from "@/shared/i18n/en/voice";
import { useUnsavedWork } from "@/shared/lib/leave-guard";
import { ask } from "@/shared/messaging/client";
import type { ResponseData } from "@/shared/messaging/contracts";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { PageTitle } from "@/shared/ui/page-layout";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { voiceSummary } from "../domain/voice-values";
import { useVoiceForm } from "./use-voice-form";
import { VoiceFields } from "./voice-fields";

type Stored = ResponseData<"voice.get">;

/** The question, and what became of it. */
function useClearing(onCleared: () => void) {
  const [status, setStatus] = useState<"closed" | "open" | "busy" | "failed">("closed");
  const clear = async () => {
    setStatus("busy");
    const answer = await ask("voice.delete", {});
    setStatus(answer.ok ? "closed" : "failed");
    if (answer.ok) onCleared();
  };
  const dialog = (
    <AlertDialog
      open={status !== "closed"}
      title={text.clear.title}
      confirmLabel={text.buttons.clear}
      isBusy={status === "busy"}
      error={status === "failed" && text.clear.failed}
      onConfirm={() => void clear()}
      onCancel={() => setStatus("closed")}
    >
      {text.clear.text}
    </AlertDialog>
  );
  return { ask: () => setStatus("open"), dialog };
}

/** What is set, or that something is not saved yet. */
function lineOf({ status, voice }: Stored, isDirty: boolean): string {
  if (isDirty) return text.unsaved;
  const parts = voice && voiceSummary(voice);
  if (parts) return text.set({ parts });
  return status === "damaged" ? "" : text.empty;
}

function VoiceEditor({ stored }: { stored: Stored }) {
  const { form, isDirty, status, save, empty } = useVoiceForm(stored.voice);
  const saveButton = useRef<HTMLButtonElement>(null);
  useUnsavedWork(isDirty);
  const clearing = useClearing(empty);
  const hasVoice = stored.status !== "none";
  const hadVoice = useRef(hasVoice);
  useEffect(() => {
    // The button that was pressed goes with the voice, and takes the focus with it.
    const isLost = document.activeElement === document.body;
    if (hadVoice.current && !hasVoice && isLost) saveButton.current?.focus();
    hadVoice.current = hasVoice;
  }, [hasVoice]);
  return (
    <div className="flex flex-col gap-8 lg:max-w-144">
      {stored.status === "damaged" && <Alert variant="danger">{text.damaged}</Alert>}
      <VoiceFields form={form} />
      <div className="flex flex-col gap-4 border-t border-border pt-6">
        {status === "not-saved" && <Alert variant="danger">{text.notSaved}</Alert>}
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {lineOf(stored, isDirty)}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button ref={saveButton} isLoading={status === "saving"} onClick={() => save()}>
            {status === "saving" ? common.saving : text.buttons.save}
          </Button>
          {hasVoice && (
            <Button variant="outline" onClick={clearing.ask}>
              {text.buttons.clear}
            </Button>
          )}
        </div>
      </div>
      {clearing.dialog}
    </div>
  );
}

/** ST3: how drafts should sound. */
export function VoiceSettings() {
  const stored = useWorkerData("voice.get", {});
  // An answer that fails later must not take away a form with the user's work in it.
  const last = stored.status === "error" ? stored.last : null;
  const shown = stored.status === "ready" ? stored.data : last;
  return (
    <>
      <PageTitle>{common.app.titles.voice}</PageTitle>
      {stored.status === "loading" && <StateLoading />}
      {stored.status === "error" && (
        <div className="mb-8">
          <StateUnreadable onTryAgain={stored.askAgain} />
        </div>
      )}
      {shown && <VoiceEditor stored={shown} />}
    </>
  );
}
