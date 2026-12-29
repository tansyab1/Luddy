import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { common } from "@/shared/i18n/en/common";
import { providers } from "@/shared/i18n/en/providers";
import type { ProviderType } from "@/shared/messaging/errors";
import { Button } from "@/shared/ui/button";
import { ConnectionResult, type Fix } from "./connection-result";
import {
  addressProblemOf,
  type ConnectValues,
  type FieldName,
  type KnownKey,
  originOf,
  type Problem,
  problemsOf,
  trimmed,
} from "./connect-values";
import { ModelListField } from "./model-list-field";
import { OriginFix } from "./origin-fix";
import { ProviderFields } from "./provider-fields";
import type { ProviderForm } from "./provider-forms";
import type { useConnection } from "./use-connection";
import { useModelList } from "./use-model-list";

const text = providers.connect;

type Place = "setup" | "row" | "list";
type ConnectFormProps = Readonly<{
  provider: ProviderType;
  description: ProviderForm;
  form: UseFormReturn<ConnectValues>;
  control: ReturnType<typeof useConnection>;
  knownKey: KnownKey | null;
  /** A step of the setup, a row that already has a heading, or below the list of the settings. */
  place: Place;
  /** A provider that works becomes the active one. */
  isForUse: boolean;
  onDone: () => void;
  onSwitch: () => void;
  /** The address turned out to be an Ollama. */
  onSetUpOllama: (origin: string) => void;
}>;

/** The button, or what runs in its place. The focus goes along with what can be pressed. */
const TestControl = ({
  provider,
  control: { connection, cancel },
  onStart,
}: Pick<ConnectFormProps, "provider" | "control"> & { onStart: () => void }) => {
  const button = useRef<HTMLButtonElement>(null);
  const { status } = connection;
  const isTesting = status === "testing";
  useEffect(() => {
    // Only a focus that was on the other button, and is lost with it.
    const isLost = document.activeElement === document.body;
    if (isLost && (isTesting || status === "cancelled")) button.current?.focus();
  }, [isTesting, status]);
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status" className="text-sm font-medium empty:hidden">
        {isTesting && text.testing({ provider: providers.names[provider] })}
        {status === "cancelled" && common.cancelled}
      </p>
      {isTesting ? (
        <Button key="cancel" ref={button} variant="outline" size="lg" onClick={cancel}>
          {common.buttons.cancel}
        </Button>
      ) : (
        <Button
          key="test"
          ref={button}
          size="lg"
          className="w-full md:w-auto"
          isLoading={status === "asking"}
          onClick={onStart}
        >
          {providers.buttons.testConnection}
        </Button>
      )}
      <p className="text-sm text-muted-foreground">{text.testNote}</p>
    </div>
  );
};

/** Chrome asks the user only in the call of a click, so nothing may be waited for before this. */
const requestAccess = (baseUrl: string) =>
  chrome.permissions.request({ origins: [`${originOf(baseUrl)}/*`] });

/** What the buttons do. Everything up to Chrome's question happens in the click itself. */
function useActions(props: ConnectFormProps, load: ReturnType<typeof useModelList>["load"]) {
  const { provider, description, form, control, knownKey, isForUse } = props;

  /** True: nothing is wrong. Otherwise the first field with an error gets the focus. */
  const isFine = (problems: readonly Problem[]): boolean => {
    for (const [name, message] of problems) form.setError(`${provider}.${name}`, { message });
    const [first] = problems;
    if (first) form.setFocus(`${provider}.${first[0]}`);
    return !first;
  };
  const test = () => {
    const values = trimmed(form.getValues(provider));
    if (!isFine(problemsOf(values, description, knownKey))) return;
    const { model, baseUrl, key: value, keyMode } = values;
    const onKeySaved = () => {
      // The worker has it now, so the page forgets it.
      form.setValue(`${provider}.key`, "");
    };
    const key = value === "" ? null : { value, keyMode };
    void control.connect(
      { provider, model, baseUrl, key, onKeySaved, isForUse },
      requestAccess(baseUrl),
    );
  };
  const findModels = () => {
    const baseUrl = form.getValues(provider).baseUrl.trim();
    const problem = addressProblemOf(baseUrl);
    if (isFine(problem ? [problem] : [])) load(baseUrl, requestAccess(baseUrl));
  };
  return { test, findModels };
}

/** The list that Ollama gives. It is asked for at once where no question to the user is needed. */
function useOwnModels({ description: { hasModelList }, form }: ConnectFormProps) {
  const models = useModelList();
  const { loadIfAllowed } = models;
  const { getValues } = form;
  useEffect(() => {
    if (hasModelList) void loadIfAllowed(getValues("ollama.baseUrl").trim());
  }, [hasModelList, loadIfAllowed, getValues]);
  return models;
}

/** The steps for an Ollama that refuses Luddy, open until something else is tested. */
function useOriginFix({ control: { connection } }: ConnectFormProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [isOpen, setOpen] = useState(false);
  const isRefused = connection.status === "failed" && connection.error.code === "E12";
  useEffect(() => {
    if (isOpen) heading.current?.focus();
  }, [isOpen]);
  const show = () => {
    setOpen(true);
    heading.current?.focus();
  };
  return { heading, isShown: isOpen && isRefused, show, hide: () => setOpen(false) };
}

/** The heading of its own stands between the choice and the fields. In a row there is one already. */
const FormSection = ({
  place,
  name,
  children,
}: Readonly<{ place: Place; name: string; children: ReactNode }>) => {
  const id = useId();
  if (place === "row") {
    return (
      <section aria-label={name} className="flex flex-col gap-6">
        {children}
      </section>
    );
  }
  const Heading = place === "setup" ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6 border-t border-border pt-6">
      <Heading id={id} className="text-lg font-semibold">
        {name}
      </Heading>
      {children}
    </section>
  );
};

/** What each button of a failure does. */
function useFix(props: ConnectFormProps, start: () => void, showOrigin: () => void) {
  const { provider, form, onSwitch, onSetUpOllama } = props;
  return (what: Fix) => {
    const { baseUrl } = trimmed(form.getValues(provider));
    if (what === "try-again") start();
    else if (what === "provider") onSwitch();
    else if (what === "origin") showOrigin();
    else if (what === "ollama") onSetUpOllama(originOf(baseUrl) ?? baseUrl);
    else form.setFocus(`${provider}.${what}`);
  };
}

/** The fields of one provider, and the test of its connection. Give it the provider as its key. */
export function ConnectForm(props: ConnectFormProps) {
  const { provider, description, form, control, knownKey, place } = props;
  const { list, clear, load } = useOwnModels(props);
  const { test, findModels } = useActions(props, load);
  const origin = useOriginFix(props);
  const { connection, reset } = control;
  const isBusy = connection.status === "asking" || connection.status === "testing";
  const { model, baseUrl } = trimmed(form.getValues(provider));
  const hasModels = list.status === "ready" && list.models.length > 0;

  const start = () => {
    origin.hide();
    test();
  };
  const edit = (field: FieldName) => {
    reset();
    if (field === "baseUrl") clear();
  };
  return (
    <FormSection place={place} name={providers.names[provider]}>
      <ProviderFields
        {...{ provider, description, form, knownKey }}
        hasMargin={place === "setup"}
        isDisabled={isBusy}
        onEdit={edit}
      />
      {description.hasModelList && (
        <ModelListField
          {...{ form, list }}
          isDisabled={isBusy}
          onLoad={findModels}
          onEdit={reset}
        />
      )}
      <ConnectionResult
        connection={connection}
        tested={{ provider, model, baseUrl }}
        onFix={useFix(props, start, origin.show)}
        doneLabel={place === "setup" ? common.buttons.continue : common.buttons.close}
        onDone={props.onDone}
      />
      {origin.isShown && <OriginFix headingRef={origin.heading} onTestAgain={start} />}
      {connection.status !== "connected" && (hasModels || !description.hasModelList) && (
        <TestControl provider={provider} control={control} onStart={start} />
      )}
    </FormSection>
  );
}
