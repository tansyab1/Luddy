import { Controller, type UseFormReturn } from "react-hook-form";
import { providers } from "@/shared/i18n/en/providers";
import type { SecretInfo } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { Field } from "@/shared/ui/field";
import { Input } from "@/shared/ui/input";
import { RadioGroup } from "@/shared/ui/radio-group";
import { TextLink } from "@/shared/ui/text-link";
import type { ProviderForm } from "./provider-forms";

const text = providers.connect;

export type ProviderValues = { key: string; model: string; keyMode: SecretInfo["keyMode"] };
/** All providers in one form, so that each keeps what was typed for it. */
export type ConnectValues = Record<ProviderType, ProviderValues>;

const KEY_MODES = [
  { value: "stored", title: text.keepStored },
  { value: "session", title: text.keepForSession },
];

type ProviderFieldsProps = Readonly<{
  provider: ProviderType;
  description: ProviderForm;
  form: UseFormReturn<ConnectValues>;
  /** The last characters of the key that was saved in this visit. */
  savedKey: string | undefined;
  isDisabled: boolean;
  onEdit: () => void;
}>;

/** Beside the key field where there is room for a margin note, below it where there is none. */
const KeyHelp = ({ provider, keyPage }: { provider: ProviderType; keyPage: string }) => {
  const names = { provider: providers.names[provider] };
  return (
    <div className="border-l border-primary pl-3 text-sm lg:absolute lg:left-full lg:ml-6 lg:w-55">
      <TextLink href={keyPage} isExternal>
        {text.getKey(names)}
      </TextLink>
      <p className="mt-1 text-muted-foreground">{text.whereKey(names)}</p>
    </div>
  );
};

export function ProviderFields(props: ProviderFieldsProps) {
  const { provider, description, form, savedKey, isDisabled, onEdit } = props;
  const { register, control, clearErrors, formState } = form;
  const errors = formState.errors[provider];
  const field = (name: "key" | "model") =>
    register(`${provider}.${name}`, {
      onChange: () => {
        clearErrors(`${provider}.${name}`);
        onEdit();
      },
    });
  return (
    <div className="flex flex-col gap-6">
      <KeyHelp provider={provider} keyPage={description.keyPage} />
      <Field
        label={text.key}
        description={savedKey !== undefined && text.keySaved({ last4: savedKey })}
        error={errors?.key?.message}
        isSubmitError
        isDisabled={isDisabled}
      >
        <Input variant="secret" autoComplete="off" {...field("key")} />
      </Field>
      <Controller
        control={control}
        name={`${provider}.keyMode`}
        render={({ field: { value, onChange } }) => (
          <Field label={text.keyStorage} isGroup isDisabled={isDisabled}>
            <RadioGroup options={KEY_MODES} value={value} onValueChange={onChange} />
            <p className="text-sm text-muted-foreground">{text.keyNote}</p>
          </Field>
        )}
      />
      <Field
        label={text.model}
        error={errors?.model?.message}
        isSubmitError
        isDisabled={isDisabled}
      >
        <Input autoComplete="off" spellCheck={false} {...field("model")} />
      </Field>
    </div>
  );
}
