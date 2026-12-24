import { type Ref, useEffect, useId, useRef, useState } from "react";
import { FocusedResult } from "@/features/providers/ui/connection-result";
import { useHostAccess } from "@/features/providers/ui/use-host-access";
import { common } from "@/shared/i18n/en/common";
import { errors } from "@/shared/i18n/en/errors";
import { providerSettings } from "@/shared/i18n/en/provider-settings";
import { providers } from "@/shared/i18n/en/providers";
import { search as text } from "@/shared/i18n/en/search";
import {
  type FocusPlan,
  useCancelFocus,
  useFocusPlan,
  useOutcomeFocus,
} from "@/shared/lib/use-focus-plan";
import type { SecretInfo } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { RadioGroup } from "@/shared/ui/radio-group";
import type { ServiceDescription } from "../domain/search-service";
import { type ServiceTest, useServiceTest } from "./use-service-test";

const { connect } = providers;
const KEY_MODES = [
  { value: "stored", title: connect.keepStored },
  { value: "session", title: connect.keepForSession },
];

const isRunning = ({ status }: ServiceTest) => status === "asking" || status === "testing";

type Keys = Readonly<{
  /** The key that searches use. */
  saved: SecretInfo | null;
  /** Entered, and not yet tested well. */
  tried: SecretInfo | null;
}>;

/** The key that the next test uses if the field stays empty. */
const usableKey = ({ saved, tried }: Keys) => [tried, saved].find((one) => one?.status === "ok");

function noteOn({ saved, tried }: Keys): string | undefined {
  if (tried?.status === "ok") {
    const words = connect.keyTried({ last4: tried.last4 });
    return saved ? `${words} ${connect.keyInUse}` : words;
  }
  if (!saved) return undefined;
  if (saved.status !== "ok") return providerSettings.keys[saved.status];
  return connect.keySaved({ last4: saved.last4 });
}

const accessMessage = ({ label, origin }: ServiceDescription) =>
  errors.requests.E13.message({
    ...{ provider: label, model: "", host: new URL(origin).host, address: origin },
  });

/** What went wrong, in the words of the error table with the name of this service. */
function wordsFor(error: AppError, service: ServiceDescription) {
  if (error.code === "policy") {
    return { message: errors.policy[error.reason].message ?? connect.notSaved, fix: "tryAgain" };
  }
  if (error.code === "E13") return { message: accessMessage(service), fix: "allowAccess" };
  const { label, origin } = service;
  const names = { provider: label, model: "", host: new URL(origin).host, address: origin };
  const message = errors.requests[error.code].message(names);
  return { message, fix: error.code === "E1" ? "checkKey" : "tryAgain" };
}

type FailureProps = Readonly<{
  error: AppError;
  service: ServiceDescription;
  onCheckKey: () => void;
  onTryAgain: () => void;
}>;

const Failure = ({ error, service, onCheckKey, onTryAgain }: FailureProps) => {
  useEffect(() => {
    goToConsentIfMissing(error);
  }, [error]);
  const { message, fix } = wordsFor(error, service);
  return (
    <FocusedResult>
      <Alert
        variant="danger"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={fix === "checkKey" ? onCheckKey : onTryAgain}
          >
            {errors.buttons[fix as "checkKey" | "allowAccess" | "tryAgain"]}
          </Button>
        }
      >
        {message}
      </Alert>
    </FocusedResult>
  );
};

type ActionProps = Readonly<{ planRef: FocusPlan; describedBy?: string; onClick: () => void }>;

const TestButton = ({ planRef, describedBy, onClick }: ActionProps) => {
  const button = useOutcomeFocus<HTMLButtonElement>(planRef);
  return (
    <Button
      ref={button}
      size="lg"
      className="w-full md:w-auto"
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {text.buttons.saveAndTest}
    </Button>
  );
};

const CancelButton = ({ planRef, onClick }: ActionProps) => {
  const button = useCancelFocus(planRef);
  return (
    <Button ref={button} variant="outline" onClick={onClick}>
      {common.buttons.cancel}
    </Button>
  );
};

type ActionsProps = Readonly<{
  isBusy: boolean;
  planRef: FocusPlan;
  noteId: string;
  onStart: () => void;
  onCancel: () => void;
  /** Null: there is no key. */
  onRemove: (() => void) | null;
}>;

const Actions = ({ isBusy, planRef, noteId, onStart, onCancel, onRemove }: ActionsProps) => (
  <div className="flex w-full flex-wrap items-center gap-3">
    {isBusy ? (
      <CancelButton planRef={planRef} onClick={onCancel} />
    ) : (
      <TestButton planRef={planRef} describedBy={noteId} onClick={onStart} />
    )}
    {onRemove && !isBusy && (
      <Button variant="ghost" onClick={onRemove}>
        {text.buttons.removeKey}
      </Button>
    )}
  </div>
);

/** What the user enters, until the worker has it. */
function useKeyFields(keys: Keys) {
  const fieldRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const known = keys.tried ?? keys.saved;
  const [keyMode, setKeyMode] = useState<SecretInfo["keyMode"]>(known?.keyMode ?? "stored");
  const [isMissing, setMissing] = useState(false);
  /** Null: there is no key to test. `entered` is null if the worker has the key already. */
  const read = () => {
    const entered = value.trim();
    if (entered !== "") return { entered: { value: entered, keyMode } };
    if (usableKey(keys)) return { entered: null };
    setMissing(true);
    fieldRef.current?.focus();
    return null;
  };
  const enter = (next: string) => {
    setValue(next);
    setMissing(false);
  };
  return {
    fieldRef,
    fields: { value, keyMode, isMissing, enter, setKeyMode },
    read,
    clear: () => setValue(""),
  };
}

type FieldsProps = Readonly<{
  fields: ReturnType<typeof useKeyFields>["fields"];
  fieldRef: Ref<HTMLInputElement>;
  note: string | undefined;
  isDisabled: boolean;
  onEdit: () => void;
}>;

const KeyFields = ({ fields, fieldRef, note, isDisabled, onEdit }: FieldsProps) => (
  <>
    <Field
      label={connect.key}
      description={note}
      error={fields.isMissing && connect.keyMissing}
      isSubmitError
      isDisabled={isDisabled}
    >
      <Input
        ref={fieldRef}
        variant="secret"
        autoComplete="off"
        value={fields.value}
        onChange={(event) => {
          fields.enter(event.target.value);
          onEdit();
        }}
      />
    </Field>
    <Field label={connect.keyStorage} isGroup isDisabled={isDisabled}>
      <RadioGroup
        options={KEY_MODES}
        value={fields.keyMode}
        onValueChange={(mode) => fields.setKeyMode(mode as SecretInfo["keyMode"])}
      />
      <p className="text-sm text-muted-foreground">{connect.keyNote}</p>
    </Field>
  </>
);

/** What the test says, visible while it runs and after Cancel. */
const TestStatus = ({ test, label }: { test: ServiceTest; label: string }) => (
  <>
    <p role="status" className="text-sm empty:sr-only">
      {isRunning(test) && text.testing({ service: label })}
      {test.status === "cancelled" && common.cancelled}
    </p>
    {test.status === "connected" && (
      <Alert variant="success" className="w-full">
        {text.connected({ service: label })}
      </Alert>
    )}
  </>
);

/** Chrome's access was taken back after the key had worked. */
const AccessLost = ({ service, onAllow }: { service: ServiceDescription; onAllow: () => void }) => (
  <Alert
    variant="warning"
    actions={
      <Button size="sm" variant="outline" onClick={onAllow}>
        {errors.buttons.allowAccess}
      </Button>
    }
  >
    {accessMessage(service)}
  </Alert>
);

type ServiceKeyProps = Keys &
  Readonly<{
    service: ServiceDescription;
    /** Another source goes on until this key has passed a test. */
    isWaiting: boolean;
    onRemove: () => void;
  }>;

/** The key of one search service: enter, test, remove (AC-029a). */
export function ServiceKey({ service, isWaiting, onRemove, ...keys }: ServiceKeyProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const { label, origin } = service;
  const { fieldRef, fields, read, clear } = useKeyFields(keys);
  const { test, run, cancel, reset } = useServiceTest(service);
  const access = useHostAccess([origin]);
  const planRef = useFocusPlan();
  const isBusy = isRunning(test);
  const start = () => {
    const key = read();
    if (!key) return;
    planRef.current = "cancel";
    void run({ key: key.entered, onKeySaved: clear, access: access.allow(origin) });
  };
  const hasLostAccess =
    usableKey(keys) && !isBusy && test.status !== "failed" && access.isMissing(origin);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6 border-t border-border pt-6">
      <h2 id={id} className="text-lg font-semibold wrap-anywhere">
        {text.keyTitle({ service: label })}
      </h2>
      {isWaiting && <p>{text.untilTested}</p>}
      {hasLostAccess && <AccessLost service={service} onAllow={() => void access.allow(origin)} />}
      <KeyFields {...{ fields, fieldRef }} note={noteOn(keys)} isDisabled={isBusy} onEdit={reset} />
      <div className="flex flex-col items-start gap-4">
        <p id={noteId} className="text-sm text-muted-foreground">
          {text.testNote}
        </p>
        <TestStatus test={test} label={label} />
        {test.status === "failed" && (
          <Failure
            {...{ error: test.error, service }}
            onCheckKey={() => fieldRef.current?.focus()}
            onTryAgain={start}
          />
        )}
        <Actions
          {...{ isBusy, planRef, noteId, onStart: start, onCancel: cancel }}
          onRemove={keys.saved || keys.tried ? onRemove : null}
        />
      </div>
    </section>
  );
}
