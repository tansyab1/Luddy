import { type RefObject, useEffect, useRef, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { HAS_GEMINI, SEARCH_SERVICE_IDS } from "@/shared/config/build-parts";
import { hrefOf, STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { providers } from "@/shared/i18n/en/providers";
import type { ResponseData } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Button } from "@/shared/ui/button";
import { RadioGroup } from "@/shared/ui/radio-group";
import { StepHeader } from "@/shared/ui/step-header";
import { hasOwnSearch } from "../domain/destination";
import { ConnectForm } from "./connect-form";
import { type ConnectValues, knownKeyOf, lastValuesOf, startValues } from "./connect-values";
import { PROVIDER_FORMS } from "./provider-forms";
import { useConnection } from "./use-connection";

const text = providers.connect;
type SettingsShown = ResponseData<"settings.get">;
const CLOUD: readonly ProviderType[] = [
  "openai",
  "anthropic",
  ...(HAS_GEMINI ? ["gemini" as const] : []),
];
const OWN: readonly ProviderType[] = ["compatible", "ollama"];

/** A provider with neither its own search nor a search service lists claims only (AC-030a). */
function descriptionOf(type: ProviderType): string {
  if (hasOwnSearch(type) || SEARCH_SERVICE_IDS.length > 0) return text.descriptions[type];
  const words = type === "gemini" ? text.geminiWithoutSearch : text.descriptions[type];
  return `${words} ${text.claimsOnly}`;
}

const optionsOf = (types: readonly ProviderType[], heading: string) =>
  types.map((type, index) => ({
    value: type,
    title: providers.names[type],
    description: descriptionOf(type),
    ...(index === 0 && { heading }),
  }));

type ProviderChoiceProps = Readonly<{
  ref: RefObject<HTMLDivElement | null>;
  value: ProviderType | "";
  onChange: (provider: ProviderType) => void;
  label: string;
  /** Leaves the others out. */
  only?: readonly ProviderType[];
}>;

/** Every provider of this build, in two groups. None is chosen, because Luddy recommends none. */
export const ProviderChoice = ({ ref, value, onChange, label, only }: ProviderChoiceProps) => {
  const among = (types: readonly ProviderType[]) =>
    only ? types.filter((type) => only.includes(type)) : types;
  return (
    <RadioGroup
      ref={ref}
      variant="choice"
      options={[
        ...optionsOf(among(CLOUD), text.cloudGroup),
        ...optionsOf(among(OWN), text.ownGroup),
      ]}
      value={value}
      onValueChange={(next) => onChange(next as ProviderType)}
      aria-label={label}
    />
  );
};

/** Puts in what was entered before, for example before a reload. What the user has typed stays. */
function useLastValues(form: UseFormReturn<ConnectValues>, settings: SettingsShown | null) {
  const isDone = useRef(false);
  const { getValues, setValue } = form;
  useEffect(() => {
    if (!settings || isDone.current) return;
    isDone.current = true;
    const start = startValues();
    for (const type of [...CLOUD, ...OWN]) {
      const last = lastValuesOf(type, settings);
      const { baseUrl, key, model } = getValues(type);
      const isUntouched =
        key === "" && baseUrl === start[type].baseUrl && model === start[type].model;
      if (last && isUntouched) setValue(type, { ...last, key: "" });
    }
  }, [settings, getValues, setValue]);
}

/** The choice of a provider and its form, for the setup and for the settings. */
export function useProviderChoice(settings: SettingsShown | null, first: ProviderType | "" = "") {
  const [provider, setProvider] = useState(first);
  const form = useForm<ConnectValues>({ defaultValues: startValues() });
  const control = useConnection();
  const group = useRef<HTMLDivElement>(null);
  useLastValues(form, settings);
  const [focusRequest, setFocusRequest] = useState(0);
  useEffect(() => {
    if (focusRequest === 0) return;
    const all = Array.from(group.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? []);
    (all.find((one) => one.ariaChecked === "true") ?? all[0])?.focus();
  }, [focusRequest]);

  const choose = (next: ProviderType | "") => {
    control.reset();
    setProvider(next);
  };
  const focusChoice = () => setFocusRequest((count) => count + 1);
  const setUpOllama = (origin: string) => {
    form.setValue("ollama.baseUrl", origin);
    choose("ollama");
    focusChoice();
  };
  return { provider, form, control, group, choose, focusChoice, setUpOllama };
}

/** The setup can be finished without an AI. */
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
  const stored = useWorkerData("settings.get", {});
  // Without an answer the form still works. The user then enters everything again.
  const settings = stored.status === "ready" ? stored.data : null;
  const choice = useProviderChoice(settings);
  const { provider, form, control, group } = choice;
  const description = provider && PROVIDER_FORMS[provider];
  return (
    <>
      <StepHeader step={3} total={STEP_ROUTES.length} title={common.app.titles.connect} />
      <div className="flex flex-col gap-6">
        <p>{text.help}</p>
        <ProviderChoice
          ref={group}
          value={provider}
          onChange={choice.choose}
          label={common.app.titles.connect}
        />
        {provider && description && (
          <ConnectForm
            key={provider}
            {...{ provider, description, form, control }}
            knownKey={knownKeyOf(provider, settings)}
            isForUse
            place="setup"
            onDone={() => (window.location.hash = hrefOf("finish"))}
            onSwitch={choice.focusChoice}
            onSetUpOllama={choice.setUpOllama}
          />
        )}
        {control.connection.status !== "connected" && <Skip />}
      </div>
    </>
  );
}
