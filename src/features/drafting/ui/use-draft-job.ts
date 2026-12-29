import { useEffect, useRef, useState } from "react";
import type { Answer } from "@/shared/messaging/client";
import type { PostContext } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { type JobFields, type JobState, useJob } from "@/shared/messaging/use-job";

/** What the side panel hands over for drafts from findings. The card in the page never has it. */
export type FromFindings = Readonly<{
  /** Findings take room, so more of the text can be missing. The panel has said so. */
  isPartKnown: boolean;
  /** Asks the worker to note the choice. It can be used once, so each request needs its own. */
  createIntent: () => Promise<Answer<"panel.draft-from-findings">>;
}>;

export const errorOf = (job: JobState): AppError | null =>
  job.status === "error" ? job.error : null;
/** The worker has found edits that this screen did not know about. */
export const isAboutEdits = (error: AppError | null) => error?.reason === "edited_drafts";

/** Calls `onStored` when a job has ended in a way that changed the store. */
export function useStoredAfter(job: JobState, onStored: () => void) {
  const hasChanged = job.status === "done" || isAboutEdits(errorOf(job));
  useEffect(() => {
    if (hasChanged) onStored();
  }, [hasChanged, onStored]);
}

type DraftFields = Extract<JobFields, { kind: "draft" }>;

/** The last job for new drafts, with the text that it was given. */
export function useDraftJob(onStored: () => void) {
  const job = useJob();
  const [sent, setSent] = useState<PostContext | null>(null);
  /** For as long as there is no job, because the worker has not noted the findings yet. */
  const [early, setEarly] = useState<JobState | null>(null);
  /** Those of the last start, for its question about edits and for trying it again. */
  const [findings, remember] = useState<FromFindings | null>(null);
  /** Another start, Cancel, or leaving: an answer that comes later starts nothing. */
  const turn = useRef(0);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );
  const state = early ?? job.state;
  useStoredAfter(state, onStored);

  const start = async (fields: DraftFields, using: FromFindings | null) => {
    const own = (turn.current += 1);
    setSent(fields.source);
    setEarly(using && { status: "running", progress: null });
    if (!using) return job.start(fields);
    const answer = await using.createIntent();
    if (own !== turn.current) return;
    setEarly(answer.ok ? null : { status: "error", error: answer.error });
    const { isPartKnown } = using;
    if (answer.ok) job.start({ ...fields, isPartKnown, intentId: answer.data.intentId });
  };
  const cancel = () => {
    turn.current += 1;
    if (early?.status === "running") setEarly({ status: "cancelled" });
    else job.cancel();
  };
  return { state, start, cancel, sent, findings, remember };
}
