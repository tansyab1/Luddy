import { useEffect, useRef, useState } from "react";
import { PRIVACY_POLICY_HREF } from "@/shared/config/privacy-policy";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { data } from "@/shared/i18n/en/data";
import { onboarding } from "@/shared/i18n/en/onboarding";
import { forgetErased, wasErased } from "@/shared/lib/erased-notice";
import { ask } from "@/shared/messaging/client";
import { goToNextStep } from "@/shared/messaging/setup-navigation";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { StepHeader } from "@/shared/ui/step-header";
import { TextLink } from "@/shared/ui/text-link";
import { Disclosure } from "./disclosure";

const text = onboarding.disclosure;
const BUTTON_CLASSES = "w-full";

type Saving = "idle" | "saving" | "failed";

const Choice = ({ onDecline }: { onDecline: () => void }) => {
  const [saving, setSaving] = useState<Saving>("idle");
  const agree = async () => {
    setSaving("saving");
    const answer = await ask("consent.agree", { disclosureVersion: DISCLOSURE_VERSION });
    if (answer.ok) await goToNextStep();
    else setSaving("failed");
  };
  const isSaving = saving === "saving";
  return (
    <>
      {saving === "failed" && <Alert variant="danger">{text.notSaved}</Alert>}
      {/* Columns of one width: no answer may look like the better one (AC-016a). */}
      <div className="grid gap-3 md:w-fit md:grid-cols-2">
        <Button
          size="lg"
          className={BUTTON_CLASSES}
          isLoading={isSaving}
          onClick={() => void agree()}
        >
          {onboarding.buttons.agree}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className={BUTTON_CLASSES}
          disabled={isSaving}
          onClick={onDecline}
        >
          {onboarding.buttons.decline}
        </Button>
      </div>
      {/* The answer waits until the choice is safely on the disk, and a busy disk can take seconds. */}
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {isSaving && common.saving}
      </p>
    </>
  );
};

const Declined = ({ onReview }: { onReview: () => void }) => {
  const words = useRef<HTMLParagraphElement>(null);
  // The pressed button is gone, and the words must be read out.
  useEffect(() => words.current?.focus(), []);
  return (
    <div className="flex flex-col items-start gap-6">
      <p ref={words} tabIndex={-1} className="text-lg text-balance outline-none">
        {text.declined}
      </p>
      <Button variant="outline" onClick={onReview}>
        {onboarding.buttons.reviewAgain}
      </Button>
    </div>
  );
};

/** True for as long as this step is shown, and only the first time. */
function useErasedNotice(): boolean {
  const [isErased] = useState(wasErased);
  useEffect(forgetErased, []);
  return isErased;
}

/** OB1. Nothing is read before the user agrees here (R-016). */
export function DisclosureStep() {
  const state = useWorkerData("state.get", {});
  const [isDeclined, setIsDeclined] = useState(false);
  // Fixed once known: agreeing here changes the state before the next step is shown.
  const [hadAgreed, setHadAgreed] = useState<boolean | null>(null);
  if (hadAgreed === null && state.status === "ready") {
    setHadAgreed(state.data.consent === "given");
  }
  const isErased = useErasedNotice();
  const review = () => {
    setIsDeclined(false);
    document.querySelector("h1")?.focus();
  };

  return (
    <>
      <StepHeader step={1} total={STEP_ROUTES.length} title={common.app.titles.consent} isDisplay />
      {isDeclined ? (
        <Declined onReview={review} />
      ) : (
        <div className="flex flex-col gap-6">
          {isErased && <Alert variant="success">{data.everything.done}</Alert>}
          <p className="text-lg text-muted-foreground">{text.intro}</p>
          <Disclosure />
          {hadAgreed ? (
            <Button size="lg" className={BUTTON_CLASSES} onClick={() => void goToNextStep()}>
              {common.buttons.continue}
            </Button>
          ) : (
            <Choice onDecline={() => setIsDeclined(true)} />
          )}
          <div className="text-sm text-muted-foreground">
            <p>{text.canWithdraw}</p>
            <TextLink href={PRIVACY_POLICY_HREF} isExternal>
              {common.app.privacyPolicy}
            </TextLink>
          </div>
        </div>
      )}
    </>
  );
}
