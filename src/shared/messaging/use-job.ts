/**
 * How a screen runs a job and follows it (FR-23). Types only are imported from the contract: the
 * worker has checked every event. Nothing is tried again; that is the user's choice.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { JobEvent, JobRequest, JobResult } from "./contracts";
import type { AppError } from "./errors";

type WithoutBase<Request> = Request extends unknown ? Omit<Request, "v" | "requestId"> : never;
export type JobFields = WithoutBase<JobRequest>;
type ProgressEvent = Extract<JobEvent, { type: "progress" }>;
export type JobProgress = Pick<ProgressEvent, "step" | "done" | "total">;

export type JobState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "running"; progress: JobProgress | null }>
  | Readonly<{ status: "done"; result: JobResult }>
  | Readonly<{ status: "error"; error: AppError }>
  | Readonly<{ status: "cancelled" }>;

type SummaryEvent = Extract<JobEvent, { type: "summary" }>;
type ClaimEvent = Extract<JobEvent, { type: "claim" }>;
/** What a research job has found so far. The claims are in the order in which they were finished. */
export type JobFindings = Readonly<{
  summary: Pick<SummaryEvent, "summary" | "opinions" | "claimCount"> | null;
  claims: readonly ClaimEvent["claim"][];
}>;
const NO_FINDINGS: JobFindings = { summary: null, claims: [] };

/** With what this event brings. The same object: nothing. */
function findingsAfter(found: JobFindings, event: JobEvent): JobFindings {
  if (event.type === "claim") return { ...found, claims: [...found.claims, event.claim] };
  if (event.type !== "summary") return found;
  const { summary, opinions, claimCount } = event;
  return { ...found, summary: { summary, opinions, claimCount } };
}

const lost = (reason: string): JobState => ({ status: "error", error: { code: "E9", reason } });

/** The state after this event. Null: nothing changed. */
function stateAfter(event: JobEvent): JobState | null {
  switch (event.type) {
    case "progress":
      return { status: "running", progress: event };
    case "result":
      return { status: "done", result: event.result };
    case "error":
      return { status: "error", error: event.error };
    default:
      return null;
  }
}

type Listeners = Readonly<{
  onState: (state: JobState) => void;
  onEvent: (event: JobEvent) => void;
}>;

/** Opens a port for one job. The returned function closes it, which cancels the job. */
function openJob(fields: JobFields, { onState, onEvent }: Listeners): () => void {
  const requestId = crypto.randomUUID();
  let isOpen = true;
  const port = chrome.runtime.connect({ name: "job" });
  const close = () => {
    isOpen = false;
    port.disconnect();
  };
  port.onMessage.addListener((event: JobEvent) => {
    if (!isOpen || event.requestId !== requestId) return;
    onEvent(event);
    const state = stateAfter(event);
    if (!state) return;
    if (state.status !== "running") close();
    onState(state);
  });
  port.onDisconnect.addListener(() => {
    if (isOpen) onState(lost("worker_stopped"));
    isOpen = false;
  });
  port.postMessage({ v: 1, requestId, ...fields });
  return close;
}

export function useJob() {
  const [state, setState] = useState<JobState>({ status: "idle" });
  const [findings, setFindings] = useState(NO_FINDINGS);
  const closeRef = useRef<(() => void) | null>(null);

  const leave = useCallback(() => {
    closeRef.current?.();
    closeRef.current = null;
  }, []);
  useEffect(() => leave, [leave]);

  const start = useCallback(
    (fields: JobFields) => {
      leave();
      setState({ status: "running", progress: null });
      setFindings(NO_FINDINGS);
      try {
        closeRef.current = openJob(fields, {
          onState: setState,
          onEvent: (event) => setFindings((found) => findingsAfter(found, event)),
        });
      } catch {
        // Chrome does this in a page that is older than the installed version.
        setState(lost("worker_unavailable"));
      }
    },
    [leave],
  );
  const cancel = useCallback(() => {
    leave();
    setState((now) => (now.status === "running" ? { status: "cancelled" } : now));
  }, [leave]);

  return { state, findings, start, cancel };
}
