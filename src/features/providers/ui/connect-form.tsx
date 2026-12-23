import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { common } from "@/shared/i18n/en/common";
import { providers } from "@/shared/i18n/en/providers";
import type { ProviderType } from "@/shared/messaging/errors";
import { Button } from "@/shared/ui/button";
import { ConnectionResult, type Fix } from "./connection-result";
import { type ConnectValues, ProviderFields } from "./provider-fields";
import type { ProviderForm } from "./provider-forms";
import type { useConnection } from "./use-connection";

const text = providers.connect;

type ConnectFormProps = Readonly<{
  provider: ProviderType;
  description: ProviderForm;
  form: UseFormReturn<ConnectValues>;
  control: ReturnType<typeof useConnection>;
  onSwitch: () => void;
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

/** What "Test connection" does. Everything up to Chrome's question happens in the click itself. */
function useStart({ provider, description: { baseUrl }, form, control }: ConnectFormProps) {
  const [savedKeys, setSavedKeys] = useState<Partial<Record<ProviderType, string>>>({});
  const savedKey = savedKeys[provider];

  /** False: something is missing. The first field with an error gets the focus. */
  const isComplete = (key: string, model: string): boolean => {
    const isKeyMissing = key === "" && savedKey === undefined;
    const isModelMissing = model === "";
    if (isModelMissing) form.setError(`${provider}.model`, { message: text.modelMissing });
    if (isKeyMissing) form.setError(`${provider}.key`, { message: text.keyMissing });
    if (isKeyMissing) form.setFocus(`${provider}.key`);
    else if (isModelMissing) form.setFocus(`${provider}.model`);
    return !isKeyMissing && !isModelMissing;
  };
  const start = () => {
    const { key: typed, model: typedModel, keyMode } = form.getValues(provider);
    const [value, model] = [typed.trim(), typedModel.trim()];
    if (!isComplete(value, model)) return;
    const onKeySaved = (last4: string) => {
      setSavedKeys((saved) => ({ ...saved, [provider]: last4 }));
      // The worker has it now, so the page forgets it.
      form.setValue(`${provider}.key`, "");
    };
    const key = value === "" ? null : { value, keyMode };
    // Chrome asks the user only in the call of a click, so nothing may be waited for before this.
    const access = chrome.permissions.request({ origins: [`${new URL(baseUrl).origin}/*`] });
    void control.connect({ provider, model, baseUrl, key, onKeySaved }, access);
  };
  return { savedKey, start };
}

/** The fields of one provider, and the test of its connection. */
export function ConnectForm(props: ConnectFormProps) {
  const { provider, description, form, control, onSwitch } = props;
  const { connection, reset } = control;
  const { savedKey, start } = useStart(props);
  const isBusy = connection.status === "asking" || connection.status === "testing";
  const { baseUrl } = description;
  const fix = (what: Fix) => {
    if (what === "try-again") start();
    else if (what === "provider") onSwitch();
    else form.setFocus(`${provider}.${what}`);
  };
  return (
    <section className="flex flex-col gap-6 border-t border-border pt-6">
      <h2 className="text-lg font-semibold">{providers.names[provider]}</h2>
      <ProviderFields
        key={provider}
        {...{ provider, description, form, savedKey }}
        isDisabled={isBusy}
        onEdit={reset}
      />
      <ConnectionResult
        connection={connection}
        tested={{ provider, model: form.getValues(provider).model.trim(), baseUrl }}
        onFix={fix}
      />
      {connection.status !== "connected" && (
        <TestControl provider={provider} control={control} onStart={start} />
      )}
    </section>
  );
}
