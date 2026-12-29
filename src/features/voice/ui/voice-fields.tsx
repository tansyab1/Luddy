import { useId } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { common } from "@/shared/i18n/en/common";
import { voice as text } from "@/shared/i18n/en/voice";
import { Field } from "@/shared/ui/field";
import { Select } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import {
  checkExpertise,
  checkPhrases,
  NO_TONE,
  SAME_AS_POST,
  type VoiceValues,
} from "../domain/voice-values";
import { VoiceSamples } from "./voice-samples";

const optionsOf = (
  first: readonly [string, string],
  rest: readonly (readonly [string, string])[],
) => [first, ...rest].map(([value, label]) => ({ value, label }));
const CHOICES = {
  tone: optionsOf([NO_TONE, text.noTone], text.tones),
  language: optionsOf([SAME_AS_POST, text.sameAsPost], text.languages),
};

type FieldsProps = Readonly<{ form: UseFormReturn<VoiceValues> }>;

const Choice = ({ form, name }: FieldsProps & Readonly<{ name: keyof typeof CHOICES }>) => (
  <Field label={text.fields[name]} isOptional>
    <Controller
      control={form.control}
      name={name}
      render={({ field: { ref, value, onChange, onBlur } }) => (
        <Select
          {...{ ref, value, onBlur }}
          options={CHOICES[name]}
          // Radix reports an empty value when the form is filled anew.
          onValueChange={(next) => next !== "" && onChange(next)}
        />
      )}
    />
  </Field>
);

/** The five fields of ST3, in its order. */
export function VoiceFields({ form }: FieldsProps) {
  const samplesId = useId();
  const { register, formState } = form;
  const { errors } = formState;
  return (
    <div className="flex flex-col gap-6">
      <Choice form={form} name="tone" />
      <Field
        isOptional
        label={text.fields.expertise}
        description={text.help.expertise}
        error={errors.expertise?.message}
      >
        <Textarea {...register("expertise", { validate: checkExpertise })} />
      </Field>
      <Choice form={form} name="language" />
      <Field
        isOptional
        label={text.fields.avoidPhrases}
        description={text.help.avoidPhrases}
        error={errors.avoidPhrases?.message}
      >
        <Textarea {...register("avoidPhrases", { validate: checkPhrases })} />
      </Field>
      <div
        role="group"
        aria-labelledby={`${samplesId}-label`}
        aria-describedby={`${samplesId}-help`}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <p id={`${samplesId}-label`} className="text-sm font-medium">
            {text.fields.samples} <span className="font-regular">{common.optional}</span>
          </p>
          <p id={`${samplesId}-help`} className="text-sm text-muted-foreground">
            {text.help.samples}
          </p>
        </div>
        <VoiceSamples form={form} />
      </div>
    </div>
  );
}
