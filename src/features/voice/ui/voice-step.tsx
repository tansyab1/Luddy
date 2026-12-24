import { type RefObject, useEffect, useRef } from "react";
import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { voice as text } from "@/shared/i18n/en/voice";
import type { VoiceProfile } from "@/shared/messaging/contracts";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { StepHeader } from "@/shared/ui/step-header";
import { useVoiceForm } from "./use-voice-form";
import { VoiceFields } from "./voice-fields";

/** For a heading that comes after the page has moved here, so the page could not focus it. */
export function useLateHeading(view: RefObject<HTMLElement | null>, title: string) {
  useEffect(() => {
    document.title = common.app.setupTitle({ title: title.replace(/\.$/, "") });
  }, [title]);
  useEffect(() => {
    const isFree = document.activeElement === document.body;
    if (isFree) view.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [view]);
}

type StepProps = Readonly<{ onSkip: () => void; onSaved: () => void }>;

const SkipButton = ({ onSkip }: Pick<StepProps, "onSkip">) => (
  <Button size="lg" variant="outline" onClick={onSkip}>
    {text.buttons.skip}
  </Button>
);

function StepForm({ stored, onSkip, onSaved }: StepProps & { stored: VoiceProfile | null }) {
  const { form, status, save } = useVoiceForm(stored);
  const isSaving = status === "saving";
  return (
    <div className="flex flex-col gap-8 lg:max-w-144">
      <VoiceFields form={form} />
      {status === "not-saved" && <Alert variant="danger">{text.notSaved}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" isLoading={isSaving} onClick={() => save(onSaved)}>
          {isSaving ? common.saving : text.buttons.saveAndFinish}
        </Button>
        {!isSaving && <SkipButton onSkip={onSkip} />}
      </div>
    </div>
  );
}

/** OB4, first part: the form of ST3. Nothing in it is needed, and neither is an answer of the store. */
export function VoiceStep({ onSkip, onSaved }: StepProps) {
  const view = useRef<HTMLDivElement>(null);
  const stored = useWorkerData("voice.get", {});
  useLateHeading(view, common.app.titles.finish);
  const last = stored.status === "error" ? stored.last : null;
  const shown = stored.status === "ready" ? stored.data : last;
  const total = STEP_ROUTES.length;
  return (
    <div ref={view}>
      <StepHeader step={total} total={total} title={common.app.titles.finish} />
      <p className="mb-8">{text.setup.optional}</p>
      {stored.status === "loading" && <StateLoading />}
      {stored.status === "error" && !shown && (
        <div className="flex flex-col items-start gap-6">
          <StateUnreadable onTryAgain={stored.askAgain} />
          <SkipButton onSkip={onSkip} />
        </div>
      )}
      {shown && <StepForm stored={shown.voice} {...{ onSkip, onSaved }} />}
    </div>
  );
}
