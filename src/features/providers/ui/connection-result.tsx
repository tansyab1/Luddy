import { type ReactNode, useEffect, useId, useRef } from "react";
import { hrefOf } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { type ErrorAction, errors } from "@/shared/i18n/en/errors";
import { providers } from "@/shared/i18n/en/providers";
import type { AppError, ProviderType } from "@/shared/messaging/errors";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import type { Connection } from "./use-connection";

const text = providers.connect;

/** Where the user can put it right. */
export type Fix = "key" | "model" | "provider" | "try-again";

const FIXES: Partial<Record<ErrorAction, Fix>> = {
  checkKey: "key",
  chooseModel: "model",
  switchProvider: "provider",
};

type Shown = Readonly<{ message: string; label: string; fix: Fix }>;
type Tested = Readonly<{ provider: ProviderType; model: string; baseUrl: string }>;

const again = { label: common.buttons.tryAgain, fix: "try-again" } as const;

function shownFor(error: AppError, { provider, model, baseUrl }: Tested): Shown {
  if (error.code === "policy") {
    return { message: errors.policy[error.reason].message ?? text.notSaved, ...again };
  }
  const { message, action } = errors.requests[error.code];
  const name = providers.names[provider];
  const { host } = new URL(baseUrl);
  const words = message({ provider: name, model, host, address: baseUrl });
  const fix = FIXES[action.panel];
  if (fix) return { message: words, label: errors.buttons[action.panel], fix };
  const label = action.panel === "allowAccess" ? errors.buttons.allowAccess : again.label;
  return { message: words, label, fix: "try-again" };
}

/** Takes the focus if it would be lost, because the button that had it is gone. */
function Result({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus();
  }, []);
  return (
    <div ref={box} tabIndex={-1} className="w-full outline-none">
      {children}
    </div>
  );
}

const Failure = ({ shown, onFix }: { shown: Shown; onFix: (fix: Fix) => void }) => (
  <Alert
    variant="danger"
    actions={
      <Button size="sm" variant="outline" onClick={() => onFix(shown.fix)}>
        {shown.label}
      </Button>
    }
  >
    {shown.message}
  </Alert>
);

const Connected = ({
  model,
  destination: { draftText, icon },
}: {
  model: string;
  destination: Extract<Connection, { status: "connected" }>["destination"];
}) => {
  const id = useId();
  const icons = [icon === "device" ? "device" : "cloud"] as const;
  return (
    <div className="flex flex-col items-start gap-4">
      <Alert variant="success" title={text.connected({ model })} className="w-full" />
      <DestinationLine id={id} line={{ text: draftText, icons }} />
      <Button
        size="lg"
        className="w-full md:w-auto"
        aria-describedby={id}
        onClick={() => (window.location.hash = hrefOf("finish"))}
      >
        {common.buttons.continue}
      </Button>
    </div>
  );
};

type ConnectionResultProps = Readonly<{
  connection: Connection;
  tested: Tested;
  onFix: (fix: Fix) => void;
}>;

/** How the last test ended, with the way on. */
export function ConnectionResult({ connection, tested, onFix }: ConnectionResultProps) {
  const error = connection.status === "failed" ? connection.error : null;
  useEffect(() => {
    if (error) goToConsentIfMissing(error);
  }, [error]);

  if (connection.status === "connected") {
    return (
      <Result key="connected">
        <Connected model={tested.model} destination={connection.destination} />
      </Result>
    );
  }
  if (connection.status === "not-saved" || error) {
    const shown = error ? shownFor(error, tested) : { message: text.notSaved, ...again };
    return (
      <Result key="failed">
        <Failure shown={shown} onFix={onFix} />
      </Result>
    );
  }
  return null;
}
