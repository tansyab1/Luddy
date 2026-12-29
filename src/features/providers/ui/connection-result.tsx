import { type ReactNode, useEffect, useId, useRef } from "react";
import { common } from "@/shared/i18n/en/common";
import { type ErrorAction, errors } from "@/shared/i18n/en/errors";
import { providers } from "@/shared/i18n/en/providers";
import { iconsOf } from "@/shared/lib/destination-icons";
import type { AppError, ProviderType } from "@/shared/messaging/errors";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { DestinationLine } from "@/shared/ui/destination-line";
import type { Connection } from "./use-connection";

const text = providers.connect;

/** Where the user can put it right. */
export type Fix = "key" | "model" | "provider" | "ollama" | "origin" | "try-again";

const FIXES: Partial<Record<ErrorAction, Fix>> = {
  checkKey: "key",
  chooseModel: "model",
  switchProvider: "provider",
  showFix: "origin",
};

type Shown = Readonly<{ message: string; label: string; fix: Fix }>;
type Tested = Readonly<{ provider: ProviderType; model: string; baseUrl: string }>;

const again = { label: common.buttons.tryAgain, fix: "try-again" } as const;

/** RS-01: Luddy found an Ollama behind a custom endpoint. */
const isOllama = (error: AppError) => error.code === "E9" && error.reason === "is_ollama";

export function shownFor(error: AppError, { provider, model, baseUrl }: Tested): Shown {
  if (error.code === "policy") {
    return { message: errors.policy[error.reason].message ?? text.notSaved, ...again };
  }
  if (isOllama(error)) {
    return { message: text.isOllama, label: providers.buttons.setUpOllama, fix: "ollama" };
  }
  const { message, action } = errors.requests[error.code];
  const name = providers.names[provider];
  const { host } = new URL(baseUrl);
  const words = message({ provider: name, model, host, address: baseUrl });
  const fix = FIXES[action.panel];
  if (fix) return { message: words, label: errors.buttons[action.panel], fix };
  // Allow access and Test again: the same test, which also asks for access.
  return { message: words, label: errors.buttons[action.panel], fix: "try-again" };
}

/** Takes the focus if it would be lost, because the button that had it is gone. */
export function FocusedResult({ children }: { children: ReactNode }) {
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

export const Failure = ({ shown, onFix }: { shown: Shown; onFix: (fix: Fix) => void }) => (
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
  doneLabel,
  onDone,
}: {
  doneLabel: string;
  model: string;
  onDone: () => void;
  destination: Extract<Connection, { status: "connected" }>["destination"];
}) => {
  const id = useId();
  return (
    <div className="flex flex-col items-start gap-4">
      <Alert variant="success" title={text.connected({ model })} className="w-full" />
      <DestinationLine id={id} line={{ text: draftText, icons: iconsOf(icon) }} />
      <Button size="lg" className="w-full md:w-auto" aria-describedby={id} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
};

type ConnectionResultProps = Readonly<{
  connection: Connection;
  tested: Tested;
  onFix: (fix: Fix) => void;
  /** The button after a test that worked. */
  doneLabel: string;
  onDone: () => void;
}>;

/** How the last test ended, with the way on. */
export function ConnectionResult(props: ConnectionResultProps) {
  const { connection, tested, onFix } = props;
  const error = connection.status === "failed" ? connection.error : null;
  useEffect(() => {
    if (error) goToConsentIfMissing(error);
  }, [error]);

  if (connection.status === "connected") {
    return (
      <FocusedResult key="connected">
        <Connected
          model={tested.model}
          destination={connection.destination}
          doneLabel={props.doneLabel}
          onDone={props.onDone}
        />
      </FocusedResult>
    );
  }
  if (connection.status === "not-saved" || error) {
    const shown = error ? shownFor(error, tested) : { message: text.notSaved, ...again };
    return (
      <FocusedResult key="failed">
        <Failure shown={shown} onFix={onFix} />
      </FocusedResult>
    );
  }
  return null;
}
