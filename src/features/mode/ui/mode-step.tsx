import { useId, useRef, useState } from "react";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { inPage } from "@/shared/i18n/en/in-page";
import { mode as text } from "@/shared/i18n/en/mode";
import { ask } from "@/shared/messaging/client";
import { goToConsentIfMissing, goToNextStep } from "@/shared/messaging/setup-navigation";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { StepHeader } from "@/shared/ui/step-header";
import { focusChoice, type Mode, ModeChoice } from "./mode-choice";

type Status = "idle" | "nothing-chosen" | "asking" | "denied" | "saving" | "not-saved";

async function save(mode: Mode): Promise<Status> {
  const answer = await ask("mode.set", { mode });
  // Access from an earlier time that Chrome keeps does not stop the setup. ST4 shows it.
  const isSaved = answer.ok || answer.error.reason === "access_kept";
  if (isSaved) await goToNextStep();
  // The page changes now, so the button goes on showing that something happens.
  if (isSaved || goToConsentIfMissing(answer.error)) return "saving";
  return "not-saved";
}

function useModeChoice() {
  const [mode, setMode] = useState<Mode | "">("");
  const [status, setStatus] = useState<Status>("idle");

  const saveAsInPage = async (asked: Promise<boolean>) => {
    if (!(await asked.catch(() => false))) return setStatus("denied");
    setStatus("saving");
    setStatus(await save("in-page"));
  };
  /** False: nothing is chosen yet. */
  const goOn = (): boolean => {
    if (mode === "") {
      setStatus("nothing-chosen");
      return false;
    }
    if (HAS_IN_PAGE && mode === "in-page") {
      setStatus("asking");
      // Chrome asks the user only in the call of a click, so nothing may be waited for before this.
      void saveAsInPage(chrome.permissions.request(LINKEDIN_ACCESS));
      return true;
    }
    setStatus("saving");
    void save(mode).then(setStatus);
    return true;
  };
  const choose = (next: Mode) => {
    setMode(next);
    setStatus("idle");
  };
  return { mode, status, choose, goOn };
}

/** What happened to the last try, below the choice. */
const Result = ({ status }: { status: Status }) => (
  <>
    {HAS_IN_PAGE && status === "denied" && <Alert variant="danger">{inPage.mode.denied}</Alert>}
    {status === "not-saved" && <Alert variant="danger">{text.notSaved}</Alert>}
    {/* The answer waits until the choice is safely on the disk, and a busy disk can take seconds. */}
    <p role="status" className="text-sm text-muted-foreground empty:sr-only">
      {HAS_IN_PAGE && status === "asking" && inPage.mode.waiting}
      {status === "saving" && common.saving}
    </p>
  </>
);

const HEADER = { step: 2, total: STEP_ROUTES.length, title: common.app.titles.mode };

/** OB2. Neither way is chosen for the user, because they differ in risk (R-017). */
export function ModeStep() {
  const { mode, status, choose, goOn } = useModeChoice();
  const group = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isBusy = status === "asking" || status === "saving";
  const handleClick = () => {
    if (!goOn()) focusChoice(group.current);
  };
  return (
    <>
      <StepHeader {...HEADER} titleId={titleId} />
      <div className="flex flex-col items-start gap-6">
        {!HAS_IN_PAGE && <p>{text.onlyChoice}</p>}
        <ModeChoice
          groupRef={group}
          labelledBy={titleId}
          mode={mode}
          onChoose={choose}
          isMissing={status === "nothing-chosen"}
          isBusy={isBusy}
        />
        <Result status={status} />
        <Button size="lg" className="w-full md:w-auto" isLoading={isBusy} onClick={handleClick}>
          {common.buttons.continue}
        </Button>
      </div>
    </>
  );
}
