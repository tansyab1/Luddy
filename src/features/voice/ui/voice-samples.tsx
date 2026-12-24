import { useEffect, useRef, useState } from "react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { WRITING_SAMPLES_MAX_COUNT } from "@/shared/config/limits";
import { voice as text } from "@/shared/i18n/en/voice";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { Textarea } from "@/shared/ui/textarea";
import { checkSample, type VoiceValues } from "../domain/voice-values";

const nameOf = (index: number) => `samples.${index}.text` as const;

/** Up to three texts of the user. The focus never gets lost when one comes or goes. */
export function VoiceSamples({ form }: { form: UseFormReturn<VoiceValues> }) {
  const { control, register, formState, setFocus } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "samples" });
  const addButton = useRef<HTMLButtonElement>(null);
  /** The sample that gets the focus once it is there. */
  const [focus, setFocusOn] = useState<Readonly<{ index: number }> | null>(null);
  useEffect(() => {
    if (!focus) return;
    if (focus.index < fields.length) setFocus(nameOf(focus.index));
    else addButton.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only after adding or removing one.
  }, [focus]);

  const add = () => {
    append({ text: "" }, { shouldFocus: false });
    setFocusOn({ index: fields.length });
  };
  const removeAt = (index: number) => {
    remove(index);
    setFocusOn({ index });
  };
  return (
    <div className="flex flex-col items-start gap-4">
      {fields.map(({ id }, index) => (
        <div key={id} className="flex w-full flex-col items-start gap-2">
          <Field
            className="w-full"
            label={text.fields.sample({ number: index + 1 })}
            error={formState.errors.samples?.[index]?.text?.message}
          >
            <Textarea {...register(nameOf(index), { validate: checkSample })} />
          </Field>
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => removeAt(index)}>
            {text.buttons.removeSample({ number: index + 1 })}
          </Button>
        </div>
      ))}
      {fields.length < WRITING_SAMPLES_MAX_COUNT && (
        <Button ref={addButton} variant="outline" onClick={add}>
          {text.buttons.addSample}
        </Button>
      )}
    </div>
  );
}
