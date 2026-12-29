import { research as text } from "@/shared/i18n/en/research";
import type { JobState } from "@/shared/messaging/use-job";

const isStep = (step: string): step is keyof typeof text.steps => Object.hasOwn(text.steps, step);

/** The step that runs now, in words. Null: none is known yet. */
export function stepOf(job: JobState): string | null {
  if (job.status !== "running" || !job.progress) return null;
  const { step, done, total } = job.progress;
  if (step === "comparing" && done !== undefined && total !== undefined) {
    return text.comparingOf({ done, total });
  }
  return isStep(step) ? text.steps[step] : null;
}

/** The same without the counting, so that a screen reader hears each step once. */
export function spokenStepOf(job: JobState): string | null {
  const progress = job.status === "running" ? job.progress : null;
  if (progress?.step === "comparing" && progress.total !== undefined) {
    return text.comparingAll({ total: progress.total });
  }
  return stepOf(job);
}
