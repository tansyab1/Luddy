import { useEffect, useRef, useState } from "react";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import { firstRoute, hrefOf, STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { finish } from "@/shared/i18n/en/finish";
import { inPage } from "@/shared/i18n/en/in-page";
import type { PublicState } from "@/shared/messaging/contracts";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { StepHeader } from "@/shared/ui/step-header";

/** Tabs that were open before Luddy do not have its control yet. */
const ReloadHint = () => {
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    chrome.tabs.query({ url: LINKEDIN_ACCESS.origins }).then(
      ({ length }) => isCurrent && setOpen(length > 0),
      () => undefined, // Not known, so nothing is claimed.
    );
    return () => {
      isCurrent = false;
    };
  }, []);
  return isOpen && <Alert variant="info">{inPage.finish.reload}</Alert>;
};

const Steps = ({ steps }: { steps: readonly string[] }) => (
  <ol>
    {steps.map((step, index) => (
      <li
        key={step}
        className="flex border-b border-b-hairline py-3 first:border-t first:border-t-hairline"
      >
        <span
          aria-hidden="true"
          className="w-margin-column-width shrink-0 text-muted-foreground tabular-nums"
        >
          {index + 1}
        </span>
        <span className="min-w-0">{step}</span>
      </li>
    ))}
  </ol>
);

const NoAi = () => (
  <div className="flex flex-col items-start gap-6">
    <p>{finish.noAiText}</p>
    <Button
      size="lg"
      className="w-full md:w-auto"
      onClick={() => (window.location.hash = hrefOf("connect"))}
    >
      {finish.buttons.connect}
    </Button>
  </div>
);

function Finished({ mode, destination }: Pick<PublicState, "mode" | "destination">) {
  const view = useRef<HTMLDivElement>(null);
  const title = destination ? finish.ready : finish.noAi;
  useEffect(() => {
    document.title = common.app.setupTitle({ title: title.replace(/\.$/, "") });
  }, [title]);
  useEffect(() => {
    // The heading comes after the page has moved here, so the page could not give it the focus.
    const isFree = document.activeElement === document.body;
    if (isFree) view.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, []);
  const isInPage = HAS_IN_PAGE && mode === "in-page";
  return (
    <div ref={view}>
      <StepHeader step={STEP_ROUTES.length} total={STEP_ROUTES.length} title={title} />
      {destination ? (
        <div className="flex flex-col gap-6">
          <Steps steps={isInPage ? inPage.finish.steps : finish.steps} />
          {isInPage && <ReloadHint />}
        </div>
      ) : (
        <NoAi />
      )}
    </div>
  );
}

/** OB4. The voice form is added by its own task; until then this is the finish view only. */
export function FinishSetup() {
  const state = useWorkerData("state.get", {});
  const first = state.status === "ready" ? firstRoute(state.data) : null;
  const missing = first === "consent" || first === "mode" ? first : null;
  useEffect(() => {
    // Not a new entry: Back would lead here and forward again.
    if (missing) window.location.replace(hrefOf(missing));
  }, [missing]);

  if (state.status === "error") return <StateUnreadable onTryAgain={state.askAgain} />;
  if (state.status === "loading" || missing) return <StateLoading />;
  return <Finished mode={state.data.mode} destination={state.data.destination} />;
}
