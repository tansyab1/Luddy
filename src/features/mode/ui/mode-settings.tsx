import { useRef, useState } from "react";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import { common } from "@/shared/i18n/en/common";
import { inPage } from "@/shared/i18n/en/in-page";
import { mode as text } from "@/shared/i18n/en/mode";
import { ask } from "@/shared/messaging/client";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { PageTitle } from "@/shared/ui/page-layout";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { focusChoice, type Mode, ModeChoice } from "./mode-choice";
import { useLinkedInAccess } from "./use-linkedin-access";

type Status =
  | ("idle" | "nothing-chosen" | "saving" | "saved" | "not-saved")
  | ("asking" | "denied" | "removing" | "access-kept");

async function save(mode: Mode): Promise<Status> {
  const answer = await ask("mode.set", { mode });
  if (answer.ok) return "saved";
  if (answer.error.reason === "access_kept") return "access-kept";
  goToConsentIfMissing(answer.error);
  return "not-saved";
}

/** Only in the call of a click: Chrome asks the user at no other time. */
const askForAccess = () => chrome.permissions.request(LINKEDIN_ACCESS).catch(() => false);

function useModeSettings(current: Mode | null) {
  const [chosen, setChosen] = useState<Mode | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const hasAccess = useLinkedInAccess();
  const mode = chosen ?? current;

  const change = async (next: Mode) => {
    if (HAS_IN_PAGE && next === "in-page") {
      const asked = askForAccess();
      setStatus("asking");
      if (!(await asked)) return setStatus("denied");
    }
    setChosen(next);
    setStatus(HAS_IN_PAGE && next === "side-panel" && hasAccess ? "removing" : "saving");
    setStatus(await save(next));
  };
  const choose = (next: Mode) => {
    setChosen(next);
    setStatus("idle");
  };
  return {
    mode,
    status,
    hasAccess,
    isPaused: HAS_IN_PAGE && current === "in-page" && hasAccess === false,
    isBusy: ["asking", "saving", "removing"].includes(status),
    choose,
    change,
    miss: () => setStatus("nothing-chosen"),
  };
}
type Settings = ReturnType<typeof useModeSettings>;

type PausedProps = Readonly<{ settings: Settings; onDone: () => void }>;

const Paused = ({ settings: { change }, onDone }: PausedProps) => {
  // The notice goes away with its buttons, so the focus moves to the choice.
  const use = (mode: Mode) => () => void change(mode).then(onDone);
  return (
    <Alert
      variant="warning"
      actions={
        <>
          <Button size="sm" onClick={use("in-page")}>
            {inPage.buttons.allowAccess}
          </Button>
          <Button size="sm" variant="outline" onClick={use("side-panel")}>
            {inPage.buttons.sidePanelOnly}
          </Button>
        </>
      }
    >
      {inPage.settings.paused}
    </Alert>
  );
};

/** What happened to the last change. */
const Result = ({ status }: { status: Status }) => (
  <>
    {HAS_IN_PAGE && status === "denied" && <Alert variant="danger">{inPage.mode.denied}</Alert>}
    {HAS_IN_PAGE && status === "access-kept" && (
      <Alert variant="danger">{inPage.settings.accessKept}</Alert>
    )}
    {status === "not-saved" && <Alert variant="danger">{text.notChanged}</Alert>}
    <p role="status" className="text-sm text-muted-foreground empty:hidden">
      {HAS_IN_PAGE && status === "asking" && inPage.mode.waiting}
      {HAS_IN_PAGE && status === "removing" && inPage.settings.removing}
      {status === "saving" && common.saving}
      {status === "saved" && common.saved}
    </p>
  </>
);

function ModeForm({ current }: { current: Mode | null }) {
  const settings = useModeSettings(current);
  const { mode, status, hasAccess, isPaused, isBusy } = settings;
  const group = useRef<HTMLDivElement>(null);
  const submit = () => {
    if (mode) return void settings.change(mode);
    settings.miss();
    focusChoice(group.current);
  };
  return (
    <div className="flex flex-col items-start gap-6">
      {!HAS_IN_PAGE && <p>{text.onlyChoice}</p>}
      {HAS_IN_PAGE && isPaused && (
        <Paused settings={settings} onDone={() => focusChoice(group.current)} />
      )}
      <ModeChoice
        groupRef={group}
        label={common.app.titles.mode}
        mode={mode ?? ""}
        onChoose={settings.choose}
        isMissing={status === "nothing-chosen"}
        isBusy={isBusy}
      />
      {HAS_IN_PAGE && hasAccess !== null && (
        <p className="text-sm">
          {hasAccess ? inPage.settings.accessGiven : inPage.settings.noAccess}
        </p>
      )}
      <Result status={status} />
      <Button className="w-full md:w-auto" isLoading={isBusy} onClick={submit}>
        {text.buttons.save}
      </Button>
    </div>
  );
}

/** ST4: where Luddy appears, and what access it holds for that. */
export function ModeSettings() {
  const stored = useWorkerData("state.get", {});
  const last = stored.status === "error" ? stored.last : null;
  const state = stored.status === "ready" ? stored.data : last;
  return (
    <>
      <PageTitle>{common.app.titles.appearance}</PageTitle>
      {stored.status === "loading" && <StateLoading />}
      {stored.status === "error" && (
        <div className="mb-8">
          <StateUnreadable onTryAgain={stored.askAgain} />
        </div>
      )}
      {state && <ModeForm current={state.mode} />}
    </>
  );
}
