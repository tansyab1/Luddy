import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { HAS_GEMINI } from "@/shared/config/build-parts";
import { hrefOf, STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { providers } from "@/shared/i18n/en/providers";
import type { ProviderType } from "@/shared/messaging/errors";
import { Button } from "@/shared/ui/button";
import { RadioGroup } from "@/shared/ui/radio-group";
import { StepHeader } from "@/shared/ui/step-header";
import { ConnectForm } from "./connect-form";
import type { ConnectValues, ProviderValues } from "./provider-fields";
import { PROVIDER_FORMS } from "./provider-forms";
import { useConnection } from "./use-connection";

const text = providers.connect;
const CLOUD: readonly ProviderType[] = [
  "openai",
  "anthropic",
  ...(HAS_GEMINI ? ["gemini" as const] : []),
];
const OWN: readonly ProviderType[] = ["compatible", "ollama"];

const optionsOf = (types: readonly ProviderType[], heading: string) =>
  types.map((type, index) => {
    const isDisabled = PROVIDER_FORMS[type] === null;
    const description = text.descriptions[type];
    return {
      value: type,
      title: providers.names[type],
      // Shown and not left out, so that nobody looks for it in vain.
      description: isDisabled ? `${description} ${text.notYet}` : description,
      isDisabled,
      ...(index === 0 && { heading }),
    };
  });

const startValues = (type: ProviderType): ProviderValues => ({
  key: "",
  model: PROVIDER_FORMS[type]?.suggestedModel ?? "",
  keyMode: "stored",
});
const START_VALUES = (): ConnectValues => ({
  openai: startValues("openai"),
  anthropic: startValues("anthropic"),
  gemini: startValues("gemini"),
  compatible: startValues("compatible"),
  ollama: startValues("ollama"),
});

const Skip = () => (
  <div className="flex flex-col items-start gap-2 border-t border-border pt-6">
    <Button
      variant="ghost"
      className="-ml-4"
      onClick={() => (window.location.hash = hrefOf("finish"))}
    >
      {providers.buttons.skip}
    </Button>
    <p className="text-sm text-muted-foreground">{text.skipNote}</p>
  </div>
);

/** OB3. The user's own account or computer answers, so Luddy recommends none (R-019). */
export function ConnectProvider() {
  const [provider, setProvider] = useState<ProviderType | "">("");
  const form = useForm<ConnectValues>({ defaultValues: START_VALUES() });
  const control = useConnection();
  const group = useRef<HTMLDivElement>(null);
  const description = provider && PROVIDER_FORMS[provider];
  const choose = (value: string) => {
    control.reset();
    setProvider(value as ProviderType);
  };
  const focusChoice = () =>
    group.current?.querySelector<HTMLElement>("[role=radio][aria-checked=true]")?.focus();
  return (
    <>
      <StepHeader step={3} total={STEP_ROUTES.length} title={common.app.titles.connect} />
      <div className="flex flex-col gap-6">
        <p>{text.help}</p>
        <RadioGroup
          ref={group}
          variant="choice"
          options={[...optionsOf(CLOUD, text.cloudGroup), ...optionsOf(OWN, text.ownGroup)]}
          value={provider}
          onValueChange={choose}
          aria-label={common.app.titles.connect}
        />
        {provider && description && (
          <ConnectForm {...{ provider, description, form, control }} onSwitch={focusChoice} />
        )}
        {control.connection.status !== "connected" && <Skip />}
      </div>
    </>
  );
}
