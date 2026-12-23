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
import { FieldError } from "@/shared/ui/field";
import { RadioGroup } from "@/shared/ui/radio-group";
import { StepHeader } from "@/shared/ui/step-header";

type Mode = "in-page" | "side-panel";
type Status = "idle" | "nothing-chosen" | "asking" | "denied" | "saving" | "not-saved";

const OPTIONS = () => [
  ...(HAS_IN_PAGE ? [{ value: "in-page", ...inPage.mode }] : []),
  { value: "side-panel", ...text.sidePanel },
];

async function save(mode: Mode): Promise<Status> {
  const answer = await ask("mode.set", { mode });
  if (answer.ok) await goToNextStep();
  // The page changes now, so the button goes on showing that something happens.
  if (answer.ok || goToConsentIfMissing(answer.error)) return "saving";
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
  const choose = (value: string) => {
    setMode(value as Mode);
    setStatus("idle");
  };
  return { mode, status, choose, goOn };
}

/** What happened to the last try, below the choice. */
const Result = ({ status }: { status: Status }) => (
  <>
    {HAS_IN_PAGE && status === "denied" && <Alert variant="danger">{inPage.mode.denied}</Alert>}
    {status === "not-saved" && <Alert variant="danger">{text.notSaved}</Alert>}
    <p role="status" className="text-sm text-muted-foreground empty:hidden">
      {HAS_IN_PAGE && status === "asking" && inPage.mode.waiting}
    </p>
  </>
);

const HEADER = { step: 2, total: STEP_ROUTES.length, title: common.app.titles.mode };

/** OB2. Neither way is chosen for the user, because they differ in risk (R-017). */
export function ModeStep() {
  const { mode, status, choose, goOn } = useModeChoice();
  const group = useRef<HTMLDivElement>(null);
  const id = useId();
  const [titleId, errorId] = [`${id}-title`, `${id}-error`];
  const isMissing = status === "nothing-chosen";
  const isBusy = status === "asking" || status === "saving";
  const options = OPTIONS();
  const handleClick = () => {
    if (!goOn()) group.current?.querySelector<HTMLElement>("[role=radio]")?.focus();
  };
  return (
    <>
      <StepHeader {...HEADER} titleId={titleId} />
      <div className="flex flex-col items-start gap-6">
        {!HAS_IN_PAGE && <p>{text.onlyChoice}</p>}
        <div className="flex w-full flex-col gap-2">
          <RadioGroup
            ref={group}
            variant="choice"
            className={options.length > 1 ? "md:grid md:grid-cols-2" : ""}
            options={options}
            value={mode}
            disabled={isBusy}
            onValueChange={choose}
            aria-labelledby={titleId}
            aria-describedby={isMissing ? errorId : undefined}
            aria-invalid={isMissing || undefined}
          />
          {isMissing && (
            <FieldError id={errorId} isAlert>
              {text.choiceMissing}
            </FieldError>
          )}
        </div>
        <Result status={status} />
        <Button size="lg" className="w-full md:w-auto" isLoading={isBusy} onClick={handleClick}>
          {common.buttons.continue}
        </Button>
      </div>
    </>
  );
}
