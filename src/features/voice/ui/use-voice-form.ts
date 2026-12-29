import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ask } from "@/shared/messaging/client";
import type { VoiceProfile } from "@/shared/messaging/contracts";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { profileOf, valuesOf, type VoiceValues } from "../domain/voice-values";

type Status = "idle" | "saving" | "not-saved";

/** The fields with the user's words, and what became of the last try to save them. */
export function useVoiceForm(stored: VoiceProfile | null) {
  const form = useForm<VoiceValues>({ defaultValues: valuesOf(stored) });
  const [status, setStatus] = useState<Status>("idle");
  const { isDirty } = form.formState;
  const { reset, getValues } = form;

  // Another page may have changed the voice. What is being typed here is never replaced.
  const key = JSON.stringify(stored);
  useEffect(() => {
    if (!isDirty) reset(valuesOf(JSON.parse(key) as VoiceProfile | null));
  }, [key, isDirty, reset]);

  /** Calls `onSaved` only if the worker has stored it. A fault moves the focus to its field. */
  const save = (onSaved?: () => void) => {
    if (status === "saving") return;
    void form.handleSubmit(async (values) => {
      setStatus("saving");
      const voice = profileOf(values);
      const answer = await ask("voice.save", { voice });
      setStatus(answer.ok ? "idle" : "not-saved");
      if (!answer.ok) return void goToConsentIfMissing(answer.error);
      // Something may have been typed since. It stays, and counts as not saved.
      const isSame = JSON.stringify(profileOf(getValues())) === JSON.stringify(voice);
      reset(valuesOf(voice), { keepValues: !isSame });
      onSaved?.();
    })();
  };
  return { form, isDirty, status, save, empty: () => reset(valuesOf(null)) };
}

export type VoiceForm = ReturnType<typeof useVoiceForm>;
