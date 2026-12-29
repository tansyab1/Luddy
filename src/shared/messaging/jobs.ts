/**
 * Runs everything that calls a provider (architecture §7.1 and §7.2). One port carries one job. The
 * runner owns the limits for running jobs, the heartbeat, the time limit and the one signal that
 * stops a job. It never tries anything again (FR-23).
 */
import { timeLimit, type TimeLimitName } from "@/shared/config/time-limits";
import { JOBS_PER_TAB_MAX_COUNT, JOBS_TOTAL_MAX_COUNT } from "@/shared/config/limits";
import type { Logger } from "@/shared/lib/logger";
import { isUuid } from "@/shared/lib/uuid";
import {
  type JobEvent,
  jobEvent,
  type JobRequest,
  type JobResult,
  type PublicState,
  type Sender,
} from "./contracts";
import { type AppError, AppFailure, type PolicyReason, type ProviderType } from "./errors";
import { type AdmittedJob, type Gate, reportable, type WorkerServices } from "./gate";
import type { WorkerEvents } from "./worker-events";

const PORT_NAME = "job";

type Kind = JobRequest["kind"];
type WithoutBase<Event> = Event extends unknown ? Omit<Event, "v" | "requestId"> : never;
type Fields = WithoutBase<JobEvent>;
type Report = Extract<Fields, { type: "progress" | "summary" | "claim" }>;

/** What the settings say now about the place that this job would send to. */
export type JobDestination = Readonly<{
  destinationId: string;
  /** Null for a search service. */
  providerType: ProviderType | null;
  model: string;
  baseUrl: string;
  isLoopback: boolean;
  /** Whether a usable key is saved for it. Some providers need none. */
  hasKey: boolean;
  /** What the shown line says about a model of Ollama. `unknown` for every other provider. */
  modelFact: "local" | "cloud" | "unknown";
  /** How the last test got an answer in the asked shape. Null: not tested. */
  jsonMode: "schema" | "object" | "prompt" | null;
  /** Where research searches now. A choice that cannot be used counts as `none`. */
  searchSource: PublicState["search"]["source"];
}>;
export type DestinationOf = (job: AdmittedJob) => Promise<JobDestination | null>;

type JobCall<K extends Kind> = Readonly<{
  from: Sender;
  /** Null for the app page, which has no workspace. */
  tabId: number | null;
  request: Extract<JobRequest, { kind: K }>;
}>;

export type JobContext = Readonly<{
  /** Its `reason` says why the job stops. */
  signal: AbortSignal;
  /** Tells the screen how far the job is. */
  report: (event: Report) => void;
  /**
   * The only way to send anything: every request goes through its own call. Consent, mode and
   * destination are checked right before `request` runs. It gets the destination that was checked, so
   * use that one and do not read the settings again.
   */
  send: <T>(request: (signal: AbortSignal, to: JobDestination) => Promise<T>) => Promise<T>;
  /**
   * The only way to store what the job made. The same checks run right before `write`, so nothing is
   * kept for a user who has taken consent back or deleted everything.
   */
  store: <T>(write: () => Promise<T>) => Promise<T>;
}>;

/** One function for each kind of job. A feature adds its own in its `worker.ts`. */
export type JobHandlers = Readonly<{
  [K in Kind]?: (call: JobCall<K>, context: JobContext) => Promise<Extract<JobResult, { kind: K }>>;
}>;
export type FeatureJobs = (services: WorkerServices) => JobHandlers;

export function joinJobs(features: readonly JobHandlers[]): JobHandlers {
  const kinds = features.flatMap((handlers) => Object.keys(handlers));
  const twice = kinds.find((kind, index) => kinds.indexOf(kind) !== index);
  if (twice) throw new Error(`Two features run ${twice}`);
  return Object.assign({}, ...features) as JobHandlers;
}

/** The reason of the signal if the screen went away: nobody waits for an error. */
const CANCELLED = Symbol("cancelled");
const refusal = (reason: PolicyReason) => new AppFailure({ code: "policy", reason });
const unusable = (reason: string) => new AppFailure({ code: "E9", reason });

function limitFor(kind: Kind, isLoopback: boolean): TimeLimitName {
  if (kind === "test") return isLoopback ? "TEST_TIMEOUT_LOOPBACK_MS" : "TEST_TIMEOUT_CLOUD_MS";
  if (kind === "draft" || kind === "adjust") {
    return isLoopback ? "DRAFT_TIMEOUT_LOOPBACK_MS" : "DRAFT_TIMEOUT_CLOUD_MS";
  }
  return "RESEARCH_JOB_TIMEOUT_MS";
}

function tabOf(job: AdmittedJob): number | null {
  if (job.from === "app") return null;
  return job.from === "page" ? job.tabId : job.request.tabId;
}

/** Fails as soon as the job must stop, so that no feature can hold it up. */
const whenStopped = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- The reason is one of ours: an AppFailure or CANCELLED.
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });

type Post = (event: Fields) => void;

/** Chrome throws if the port has closed. Then nobody waits for the event. */
function postTo(port: chrome.runtime.Port, event: JobEvent): void {
  try {
    port.postMessage(event);
  } catch {
    // The screen is gone. Its own end of the port shows that the job was cancelled.
  }
}

/** Sends only what fits the contract. */
const createPost =
  (port: chrome.runtime.Port, requestId: string): Post =>
  (event) => {
    const { data } = jobEvent.safeParse({ v: 1, requestId, ...event });
    if (!data) throw unusable("invalid_answer");
    postTo(port, data);
  };

type End =
  | Readonly<{ type: "completed" }>
  | Readonly<{ type: "cancelled" }>
  | Readonly<{ type: "failed"; error: AppError }>;

type Options = Readonly<{
  gate: Pick<Gate, "admitJob" | "recheckJob">;
  destinationOf: DestinationOf;
  handlers: JobHandlers;
  events: Pick<WorkerEvents, "publish">;
  logger: Logger;
}>;
type Running = Readonly<{
  job: AdmittedJob;
  post: Post;
  controller: AbortController;
  /** Filled by the first check. */
  start: { hadKey: boolean };
}>;

/** Whether the job may go on now. It gives the destination that the user was shown, or fails. */
async function check(
  { job, start }: Running,
  { gate, destinationOf }: Options,
): Promise<JobDestination> {
  const reason = await gate.recheckJob(job);
  if (reason) throw refusal(reason);
  const destination = await destinationOf(job);
  if (destination?.destinationId !== job.request.destinationId) {
    throw refusal("destination_changed");
  }
  if (start.hadKey && !destination.hasKey) throw refusal("destination_changed");
  return destination;
}

/** The last check before anything is sent or stored. */
async function confirm(running: Running, options: Options): Promise<JobDestination> {
  const { signal } = running.controller;
  signal.throwIfAborted();
  const destination = await check(running, options);
  signal.throwIfAborted();
  return destination;
}

const timeUp = (provider: ProviderType | null) =>
  new AppFailure({ code: "E4", reason: "time_limit", provider: provider ?? undefined });

/** Research makes several calls, so each one also has a limit of its own (architecture §7.2). */
async function sendTo<T>(
  destination: JobDestination,
  { job, controller }: Running,
  request: (signal: AbortSignal, to: JobDestination) => Promise<T>,
): Promise<T> {
  const { kind } = job.request;
  if (kind !== "research" && kind !== "check-claim") return request(controller.signal, destination);
  const call = new AbortController();
  const limit = setTimeout(
    () => call.abort(timeUp(destination.providerType)),
    timeLimit("RESEARCH_CALL_TIMEOUT_MS"),
  );
  const signal = AbortSignal.any([controller.signal, call.signal]);
  try {
    // It listens first, so the reason of the stop comes before whatever the request makes of it.
    return await Promise.race([whenStopped(signal), request(signal, destination)]);
  } finally {
    clearTimeout(limit);
  }
}

/** Runs the feature's part. Gives the result, or fails with what stopped it. */
async function perform(running: Running, options: Options): Promise<JobResult> {
  const { job, post, controller } = running;
  const { signal } = controller;
  const { from, request } = job;
  // The kind of the request picks the handler for that kind.
  const handler = options.handlers[request.kind] as
    ((call: object, context: JobContext) => Promise<JobResult>) | undefined;
  if (!handler) throw unusable("not_available");
  const context: JobContext = {
    signal,
    report: (event) => {
      if (!signal.aborted) post(event);
    },
    send: async (request) => sendTo(await confirm(running, options), running, request),
    store: async (write) => {
      await confirm(running, options);
      return write();
    },
  };
  const result = await handler({ from, tabId: tabOf(job), request }, context);
  if (result.kind !== request.kind) throw unusable("invalid_answer");
  return result;
}

function endOf(error: unknown, { signal }: AbortController): End {
  const cause: unknown = signal.aborted ? signal.reason : error;
  return cause === CANCELLED ? { type: "cancelled" } : { type: "failed", error: reportable(cause) };
}

const outcomeOf = (end: End) => {
  if (end.type !== "failed") return end.type;
  return end.error.code === "policy" ? end.error.reason : end.error.code;
};

/** Runs one job between its heartbeat and its time limit, and stops both whatever happens. */
async function runToEnd(
  running: Running,
  options: Options,
  onDestination: (destination: JobDestination) => void,
): Promise<End> {
  const { job, post, controller } = running;
  const beat = setInterval(() => post({ type: "heartbeat" }), timeLimit("HEARTBEAT_INTERVAL_MS"));
  const startedAt = performance.now();
  let limit: ReturnType<typeof setTimeout> | undefined;
  const limitTo = (isLoopback: boolean, provider: ProviderType | null) => {
    clearTimeout(limit);
    const limitMs = timeLimit(limitFor(job.request.kind, isLoopback));
    const leftMs = limitMs - (performance.now() - startedAt);
    limit = setTimeout(() => controller.abort(timeUp(provider)), leftMs);
  };
  // The first check has a limit too: if the storage never answers, the job must not keep its place.
  limitTo(false, null);
  const work = async () => {
    const destination = await confirm(running, options);
    running.start.hadKey = destination.hasKey;
    onDestination(destination);
    limitTo(destination.isLoopback, destination.providerType);
    const result = await perform(running, options);
    controller.signal.throwIfAborted();
    post({ type: "result", result });
  };
  try {
    await Promise.race([work(), whenStopped(controller.signal)]);
    return { type: "completed" };
  } catch (error) {
    return endOf(error, controller);
  } finally {
    clearInterval(beat);
    clearTimeout(limit);
    // Ends any request that the feature left open.
    controller.abort(CANCELLED);
  }
}

/** Which jobs run now. Chrome ends an idle worker, but never one with a job, so memory is enough. */
function createPlaces() {
  let jobs: readonly Running[] = [];
  const isBusy = (job: AdmittedJob) => {
    const inTab = jobs.filter((other) => tabOf(other.job) === tabOf(job));
    return jobs.length >= JOBS_TOTAL_MAX_COUNT || inTab.length >= JOBS_PER_TAB_MAX_COUNT;
  };
  return {
    all: () => jobs,
    /** Nothing waits between the check and taking the place, so two requests cannot share one. */
    use: async (running: Running, work: () => Promise<End>): Promise<End> => {
      if (isBusy(running.job)) return endOf(refusal("busy"), running.controller);
      jobs = [...jobs, running];
      try {
        return await work();
      } finally {
        jobs = jobs.filter((other) => other !== running);
      }
    },
  };
}

/** Tells the screen, the other parts of the worker and the log how the job ended, once each. */
async function runAndTell(
  running: Running,
  options: Options,
  places: ReturnType<typeof createPlaces>,
): Promise<void> {
  const { kind, requestId } = running.job.request;
  const startedAt = Date.now();
  let providerType: ProviderType | null = null;
  const end = await places.use(running, () =>
    runToEnd(running, options, (destination) => {
      ({ providerType } = destination);
    }),
  );
  const durationMs = Date.now() - startedAt;
  if (end.type === "failed") running.post({ type: "error", error: end.error });
  const outcome = outcomeOf(end);
  await options.events.publish({ type: "job.finished", kind, outcome, providerType });
  await options.logger.log({
    event: "job_finished",
    requestId: isUuid(requestId) ? requestId : null,
    providerType,
    code: outcome === "completed" || outcome === "cancelled" ? null : outcome,
    durationMs,
  });
}

function refuse(port: chrome.runtime.Port, request: unknown, error: AppError): void {
  const requestId = (request as { requestId?: unknown } | null)?.requestId;
  const { data } = jobEvent.safeParse({ v: 1, requestId, type: "error", error });
  // Without a usable ID nobody can be answered. The screen sees that the port closed.
  if (data) postTo(port, data);
  else port.disconnect();
}

export function createJobRunner(options: Options) {
  const { gate } = options;
  const places = createPlaces();

  const start = async (
    port: chrome.runtime.Port,
    request: unknown,
    controller: AbortController,
  ) => {
    const admission = await gate.admitJob(request, port.sender);
    if (!admission.ok) return refuse(port, request, admission.error);
    const { job } = admission;
    const post = createPost(port, job.request.requestId);
    return runAndTell({ job, post, controller, start: { hadKey: false } }, options, places);
  };

  return {
    /** For `chrome.runtime.onConnect`. A closed port cancels its job, even one not yet admitted. */
    accept: (port: chrome.runtime.Port): void => {
      if (port.name !== PORT_NAME) return;
      const controller = new AbortController();
      let isUsed = false;
      port.onDisconnect.addListener(() => controller.abort(CANCELLED));
      port.onMessage.addListener((request: unknown) => {
        if (isUsed) return;
        isUsed = true;
        void start(port, request, controller);
      });
    },

    /**
     * Call it after every write. A job ends when consent was taken back, or when the mode, its
     * destination or the key for it changed or went away (NR-109).
     */
    recheck: async (): Promise<void> => {
      const stopIfRefused = (running: Running) =>
        check(running, options).catch((error: unknown) =>
          running.controller.abort(new AppFailure(reportable(error))),
        );
      await Promise.all(places.all().map(stopIfRefused));
    },
  };
}
