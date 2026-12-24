import { Controller, type UseFormReturn } from "react-hook-form";
import { providers } from "@/shared/i18n/en/providers";
import { cn } from "@/shared/lib/cn";
import type { ProviderType } from "@/shared/messaging/errors";
import { Alert } from "@/shared/ui/alert";
import { Field } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { RadioGroup } from "@/shared/ui/radio-group";
import { TextLink } from "@/shared/ui/text-link";
import { isOnThisComputer } from "../domain/addresses";
import { type ConnectValues, type FieldName, type KnownKey, originOf } from "./connect-values";
import type { ProviderForm } from "./provider-forms";

const text = providers.connect;

const KEY_MODES = [
  { value: "stored", title: text.keepStored },
  { value: "session", title: text.keepForSession },
];

type ProviderFieldsProps = Readonly<{
  provider: ProviderType;
  description: ProviderForm;
  form: UseFormReturn<ConnectValues>;
  knownKey: KnownKey | null;
  isDisabled: boolean;
  /** There is a free margin beside the fields for the help. */
  hasMargin: boolean;
  onEdit: (field: FieldName) => void;
}>;

/** What a field needs from the form. A change takes its error and the last result away. */
const propsOf = ({ provider, form, onEdit }: ProviderFieldsProps, name: FieldName) =>
  form.register(`${provider}.${name}`, {
    onChange: () => {
      form.clearErrors(`${provider}.${name}`);
      onEdit(name);
    },
  });
const errorOf = ({ provider, form }: ProviderFieldsProps, name: FieldName) =>
  form.formState.errors[provider]?.[name]?.message;

/** Beside the key field where there is room for a margin note, below it where there is none. */
type KeyHelpProps = Readonly<{ provider: ProviderType; keyPage: string; hasMargin: boolean }>;
const KeyHelp = ({ provider, keyPage, hasMargin }: KeyHelpProps) => {
  const names = { provider: providers.names[provider] };
  return (
    <div
      className={cn(
        "border-l border-primary pl-3 text-sm",
        hasMargin && "lg:absolute lg:left-full lg:ml-6 lg:w-55",
      )}
    >
      <TextLink href={keyPage} isExternal>
        {text.getKey(names)}
      </TextLink>
      <p className="mt-1 text-muted-foreground">
        {provider === "gemini" ? text.whereGeminiKey : text.whereKey(names)}
      </p>
    </div>
  );
};

/** Which key the next test uses if the field stays empty. */
const KnownKeyNote = ({ known }: { known: KnownKey }) => {
  const { last4, isTried, hasOther } = known;
  if (!isTried) return text.keySaved({ last4 });
  return hasOther ? `${text.keyTried({ last4 })} ${text.keyInUse}` : text.keyTried({ last4 });
};

const KeyFields = (props: ProviderFieldsProps) => {
  const { provider, description, form, knownKey, isDisabled } = props;
  const isForThisAddress = knownKey?.origin === originOf(form.watch(`${provider}.baseUrl`));
  return (
    <>
      {description.keyPage && (
        <KeyHelp provider={provider} keyPage={description.keyPage} hasMargin={props.hasMargin} />
      )}
      <Field
        label={text.key}
        isOptional={description.key === "optional"}
        description={knownKey && isForThisAddress && <KnownKeyNote known={knownKey} />}
        error={errorOf(props, "key")}
        isSubmitError
        isDisabled={isDisabled}
      >
        <Input variant="secret" autoComplete="off" {...propsOf(props, "key")} />
      </Field>
      <Controller
        control={form.control}
        name={`${provider}.keyMode`}
        render={({ field: { value, onChange } }) => (
          <Field label={text.keyStorage} isGroup isDisabled={isDisabled}>
            <RadioGroup options={KEY_MODES} value={value} onValueChange={onChange} />
            <p className="text-sm text-muted-foreground">{text.keyNote}</p>
          </Field>
        )}
      />
    </>
  );
};

const ModelField = (props: ProviderFieldsProps) => (
  <Field
    label={text.model}
    error={errorOf(props, "model")}
    isSubmitError
    isDisabled={props.isDisabled}
  >
    <Input autoComplete="off" spellCheck={false} {...propsOf(props, "model")} />
  </Field>
);

const AddressField = (props: ProviderFieldsProps) => {
  const { provider, form, isDisabled } = props;
  const isCustom = provider === "compatible";
  const isHere = isOnThisComputer(form.watch(`${provider}.baseUrl`).trim());
  return (
    <>
      <Field
        label={isCustom ? text.baseUrl : text.address}
        description={isCustom && text.baseUrlHelp}
        error={errorOf(props, "baseUrl")}
        isSubmitError
        isDisabled={isDisabled}
      >
        <Input
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...propsOf(props, "baseUrl")}
        />
      </Field>
      {isCustom && isHere && <Alert variant="warning">{text.unknownContext}</Alert>}
    </>
  );
};

/** The fields of one provider, in the order of ux-spec OB3. A list of models has its own field. */
export function ProviderFields(props: ProviderFieldsProps) {
  const { address, key, hasModelList } = props.description;
  const keyFields = key !== "none" && <KeyFields {...props} />;
  if (address.kind === "fixed") {
    return (
      <div className="flex flex-col gap-6">
        {keyFields}
        <ModelField {...props} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <AddressField {...props} />
      {!hasModelList && <ModelField {...props} />}
      {keyFields}
    </div>
  );
}
