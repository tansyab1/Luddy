import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../tests/setup/fake-port";
import type { JobEvent, JobRequest } from "./contracts";
import { type AppError, AppFailure, type PolicyReason } from "./errors";
import type { AdmittedJob } from "./gate";
import {
  createJobRunner,
  type JobContext,
  type JobDestination,
  type JobHandlers,
  joinJobs,
} from "./jobs";

const REQUEST_ID = "3f0c1a52-6a0e-4f0b-9a53-0d6a5a1f2b11";
const PRIVATE_TEXT = "made-up private text";
const HEARTBEAT_MS = 20_000;
const RESEARCH_CALL_MS = 120_000;
const cloud: JobDestination = {
  destinationId: "shown",
  providerType: "openai",
  model: "model-a",
  baseUrl: "https://api.openai.com",
  isLoopback: false,
  hasKey: true,
  modelFact: "unknown",
  jsonMode: "schema",
  searchSource: "none",
};

const test = {
  v: 1,
  requestId: REQUEST_ID,
  destinationId: "shown",
  kind: "test",
  target: "openai",
};
const claimIn = (tabId: number) => ({
  v: 1,
  requestId: REQUEST_ID,
  destinationId: "shown",
  kind: "check-claim",
  tabId,
  researchId: "research-1",
  claimId: "claim-1",
});
const draft = {
  v: 1,
  requestId: REQUEST_ID,
  destinationId: "shown",
  kind: "draft",
  task: "comment",
  source: {
    origin: "page",
    text: PRIVATE_TEXT,
    target: null,
    comments: [],
    isShortened: false,
    hasMedia: false,
  },
};
const testDone = { kind: "test", target: "openai" } as const;
const claimDone = {
  kind: "check-claim",
  researchId: "research-1",
  claim: { claimId: "claim-1", text: "A claim", status: "not-checked", query: "a claim" },
  usage: { aiRequests: 1, searches: null },
} as const;

const admitJob = vi.fn();
const recheckJob = vi.fn<(job: AdmittedJob) => Promise<PolicyReason | null>>();
const destinationOf = vi.fn<(job: AdmittedJob) => Promise<JobDestination | null>>();
const publish = vi.fn<(event: object) => Promise<void>>();
const log = vi.fn<(entry: object) => Promise<void>>();
/** Stands for the call to a provider. */
const request = vi.fn<(signal: AbortSignal, to: JobDestination) => Promise<void>>();

const admit = (job: JobRequest): AdmittedJob =>
  job.kind === "test"
    ? { from: "app", request: job }
    : "tabId" in job
      ? { from: "panel", request: job }
      : { from: "page", tabId: 3, request: job };

const sending: JobHandlers = {
  test: async (_call, { send }) => {
    await send(request);
    return testDone;
  },
  "check-claim": async (_call, { send }) => {
    await send(request);
    return claimDone;
  },
};
const runnerWith = (handlers: JobHandlers = sending) =>
  createJobRunner({
    gate: { admitJob, recheckJob },
    destinationOf,
    handlers,
    events: { publish },
    logger: { log },
  });
let runner = runnerWith();

/** Opens a port as a screen does, sends the request and collects the answers. */
function open(message: unknown = test, on = runner) {
  const { worker, screen } = createFakePort({ id: "sender" });
  const received: JobEvent[] = [];
  let isClosed = false;
  screen.onMessage.addListener((event: JobEvent) => void received.push(event));
  screen.onDisconnect.addListener(() => {
    isClosed = true;
  });
  on.accept(worker);
  screen.postMessage(message);
  return { received, screen, worker, isClosed: () => isClosed };
}
const settle = () => vi.advanceTimersByTimeAsync(0);
/** A provider that never answers, and stops only when told to. */
const hang = (signal: AbortSignal) =>
  new Promise<void>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error(PRIVATE_TEXT)), { once: true });
  });
const event = (fields: object) => ({ v: 1, requestId: REQUEST_ID, ...fields });
const failed = (error: AppError) => event({ type: "error", error });
const refused = (reason: PolicyReason) => failed({ code: "policy", reason });
const outcomes = () =>
  publish.mock.calls.map(([published]) => (published as { outcome: string }).outcome);

beforeEach(() => {
  vi.useFakeTimers();
  admitJob.mockReset().mockImplementation((job: JobRequest) => {
    return Promise.resolve({ ok: true, job: admit(job) });
  });
  recheckJob.mockReset().mockResolvedValue(null);
  destinationOf.mockReset().mockResolvedValue(cloud);
  publish.mockReset().mockResolvedValue(undefined);
  log.mockReset().mockResolvedValue(undefined);
  request.mockReset().mockResolvedValue(undefined);
  runner = runnerWith();
});
afterEach(() => vi.useRealTimers());

describe("a job", () => {
  it("is admitted by the gate with its real sender, runs once and answers", async () => {
    const { received, worker } = open();
    await settle();

    expect(admitJob).toHaveBeenCalledExactlyOnceWith(test, worker.sender);
    expect(received).toEqual([event({ type: "result", result: testDone })]);
    expect(request).toHaveBeenCalledOnce();
  });

  it("publishes its end once and logs it without text", async () => {
    open();
    await settle();

    expect(publish).toHaveBeenCalledExactlyOnceWith({
      type: "job.finished",
      kind: "test",
      outcome: "completed",
      providerType: "openai",
    });
    expect(log).toHaveBeenCalledExactlyOnceWith({
      event: "job_finished",
      requestId: REQUEST_ID,
      providerType: "openai",
      code: null,
      durationMs: 0,
    });
  });

  it("leaves an ID that is not random out of the log", async () => {
    open({ ...test, requestId: "chosen_by_someone" });
    await settle();

    expect(log).toHaveBeenCalledWith(expect.objectContaining({ requestId: null }));
  });

  it("reports its steps in order", async () => {
    const { received } = open(
      test,
      runnerWith({
        test: (_call, { report }) => {
          report({ type: "progress", step: "testing", done: 1, total: 2 });
          return Promise.resolve(testDone);
        },
      }),
    );
    await settle();

    expect(received).toEqual([
      event({ type: "progress", step: "testing", done: 1, total: 2 }),
      event({ type: "result", result: testDone }),
    ]);
  });

  it("a port with another name is left alone", async () => {
    const { worker, screen } = createFakePort(undefined, "other");
    runner.accept(worker);
    screen.postMessage(test);
    await settle();

    expect(admitJob).not.toHaveBeenCalled();
  });

  it("one port carries one job", async () => {
    const { screen } = open();
    screen.postMessage(test);
    await settle();
    screen.postMessage(test);
    await settle();

    expect(admitJob).toHaveBeenCalledOnce();
  });

  it("knows the tab of a page job from the sender and of a panel job from the request", async () => {
    const tabs: unknown[] = [];
    const handlers: JobHandlers = {
      draft: ({ from, tabId }) => {
        tabs.push([from, tabId]);
        return Promise.reject(new Error());
      },
      "check-claim": ({ from, tabId }) => {
        tabs.push([from, tabId]);
        return Promise.resolve(claimDone);
      },
      test: ({ from, tabId }) => {
        tabs.push([from, tabId]);
        return Promise.resolve(testDone);
      },
    };
    const own = runnerWith(handlers);
    for (const message of [draft, claimIn(9), test]) {
      open(message, own);
      await settle();
    }

    expect(tabs).toEqual([
      ["page", 3],
      ["panel", 9],
      ["app", null],
    ]);
  });
});

describe("a refused job", () => {
  it("passes on the refusal of the gate, and is no job yet", async () => {
    const error = { code: "policy", reason: "consent_missing" };
    admitJob.mockResolvedValue({ ok: false, error });
    const { received } = open();
    await settle();

    expect(received).toEqual([refused("consent_missing")]);
    expect(destinationOf).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([null, "text", {}, { requestId: "not allowed!" }])(
    "closes the port if the request %j has no ID to answer to",
    async (message) => {
      const error = { code: "policy", reason: "invalid_request" };
      admitJob.mockResolvedValue({ ok: false, error });
      const { received, isClosed } = open(message);
      await settle();

      expect(received).toEqual([]);
      expect(isClosed()).toBe(true);
    },
  );

  it("a second job in one tab is busy, one in another tab runs", async () => {
    request.mockImplementation(hang);
    open(claimIn(1));
    await settle();
    const second = open(claimIn(1));
    const other = open(claimIn(2));
    await settle();

    expect(second.received).toEqual([refused("busy")]);
    expect(other.received).toEqual([]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(outcomes()).toEqual(["busy"]);
  });

  it("a third job is busy, also if all three arrive together", async () => {
    request.mockImplementation(hang);
    const jobs = [claimIn(1), claimIn(2), claimIn(3)].map((job) => open(job));
    await settle();

    expect(jobs.map(({ received }) => received)).toEqual([[], [], [refused("busy")]]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("a finished or cancelled job makes room", async () => {
    open(claimIn(1));
    await settle();
    request.mockImplementation(hang);
    const { screen } = open(claimIn(1));
    await settle();
    screen.disconnect();
    await settle();
    request.mockResolvedValue(undefined);
    const last = open(claimIn(1));
    await settle();

    expect(last.received).toEqual([event({ type: "result", result: claimDone })]);
  });

  it("a kind that no feature runs yet is not available", async () => {
    const { received } = open(test, runnerWith({}));
    await settle();

    expect(received).toEqual([failed({ code: "E9", reason: "not_available" })]);
    expect(outcomes()).toEqual(["E9"]);
  });
});

describe("the destination that the user saw", () => {
  it.each([
    ["another one", { ...cloud, destinationId: "changed" }],
    ["none", null],
  ])("%s now: the job stops before sending", async (_name, now) => {
    destinationOf.mockResolvedValue(now);
    const { received } = open();
    await settle();

    expect(received).toEqual([refused("destination_changed")]);
    expect(request).not.toHaveBeenCalled();
    expect(outcomes()).toEqual(["destination_changed"]);
  });

  it("cannot be read: the job stops before sending", async () => {
    destinationOf.mockRejectedValue(new Error(PRIVATE_TEXT));
    const { received } = open();
    await settle();

    expect(received).toEqual([failed({ code: "E9", reason: "internal_error" })]);
    expect(request).not.toHaveBeenCalled();
  });

  it("is compared again right before each request", async () => {
    const twice: JobHandlers = {
      test: async (_call, { send }) => {
        await send(request);
        destinationOf.mockResolvedValue({ ...cloud, destinationId: "changed" });
        await send(request);
        return testDone;
      },
    };
    const { received } = open(test, runnerWith(twice));
    await settle();

    expect(received).toEqual([refused("destination_changed")]);
    expect(request).toHaveBeenCalledOnce();
  });

  it("is given to the request as it was confirmed", async () => {
    destinationOf.mockResolvedValueOnce(cloud).mockResolvedValue({ ...cloud, model: "model-b" });
    open();
    await settle();

    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(AbortSignal), {
      ...cloud,
      model: "model-b",
    });
  });
});

describe("storing a result", () => {
  const write = vi.fn<() => Promise<string>>();
  const run = async (before: (own: JobContext) => void | Promise<void> = () => {}) => {
    write.mockReset().mockResolvedValue("stored");
    let kept: unknown;
    const own = runnerWith({
      test: async (_call, context) => {
        await before(context);
        kept = await context.store(write);
        return testDone;
      },
    });
    const opened = open(test, own);
    await settle();
    return { ...opened, kept: () => kept, own };
  };

  it("runs the write and gives its answer", async () => {
    const { kept, received } = await run();

    expect(kept()).toBe("stored");
    expect(received).toEqual([event({ type: "result", result: testDone })]);
  });

  it.each([
    ["consent was withdrawn or everything deleted", "consent_missing"],
    ["the mode is off", "mode_off"],
  ] as const)("is refused if %s", async (_name, reason) => {
    const { received } = await run(() => void recheckJob.mockResolvedValue(reason));

    expect(write).not.toHaveBeenCalled();
    expect(received).toEqual([refused(reason)]);
  });

  it("is refused if the destination changed", async () => {
    const { received } = await run(() => void destinationOf.mockResolvedValue(null));

    expect(write).not.toHaveBeenCalled();
    expect(received).toEqual([refused("destination_changed")]);
  });

  it("is refused after the job was stopped", async () => {
    let goOn = () => {};
    const { screen } = await run(() => new Promise((resolve) => (goOn = resolve)));
    screen.disconnect();
    goOn();
    await settle();

    expect(write).not.toHaveBeenCalled();
  });
});

describe("one signal stops a job", () => {
  const start = async (message: unknown = test) => {
    request.mockImplementation(hang);
    const job = open(message);
    await settle();
    const signal = request.mock.lastCall?.[0];
    if (!signal) throw new Error("the job did not send");
    return { ...job, signal };
  };

  it("when the screen closes the port", async () => {
    const { screen, signal, received } = await start();
    screen.disconnect();
    await settle();

    expect(signal.aborted).toBe(true);
    expect(received).toEqual([]);
    expect(outcomes()).toEqual(["cancelled"]);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ code: null }));
  });

  it("also while the gate still decides: nothing is sent", async () => {
    const { screen } = open();
    screen.disconnect();
    await settle();

    expect(request).not.toHaveBeenCalled();
    expect(outcomes()).toEqual(["cancelled"]);
  });

  it.each(["consent_missing", "mode_off"] as const)("when the user changes it: %s", async (why) => {
    const { signal, received } = await start();
    recheckJob.mockResolvedValue(why);
    await runner.recheck();
    await settle();

    expect(signal.aborted).toBe(true);
    expect(received).toEqual([refused(why)]);
    expect(outcomes()).toEqual([why]);
  });

  it.each([
    ["the destination changed", { ...cloud, destinationId: "changed" }],
    ["the provider was removed", null],
    ["the key was deleted", { ...cloud, hasKey: false }],
  ])("when %s during a request", async (_name, now) => {
    const { signal, received } = await start();
    destinationOf.mockResolvedValue(now);
    await runner.recheck();
    await settle();

    expect(signal.aborted).toBe(true);
    expect(received).toEqual([refused("destination_changed")]);
  });

  it("when the destination cannot be read any more", async () => {
    const { signal, received } = await start();
    destinationOf.mockRejectedValue(new Error(PRIVATE_TEXT));
    await runner.recheck();
    await settle();

    expect(signal.aborted).toBe(true);
    expect(received).toEqual([failed({ code: "E9", reason: "internal_error" })]);
  });

  it("goes on without a key if there was none at the start", async () => {
    destinationOf.mockResolvedValue({ ...cloud, hasKey: false });
    const { signal } = await start();
    await runner.recheck();

    expect(signal.aborted).toBe(false);
  });

  it("asks for the destination of the job itself", async () => {
    await start();
    destinationOf.mockClear();
    await runner.recheck();

    expect(destinationOf).toHaveBeenCalledExactlyOnceWith(admit(test as JobRequest));
  });

  it("goes on if a write changed nothing that matters to the job", async () => {
    const { signal } = await start();
    await runner.recheck();

    expect(signal.aborted).toBe(false);
  });

  it("does not send if consent went between the check of the gate and the start", async () => {
    recheckJob.mockResolvedValue("consent_missing");
    const { received } = open();
    await settle();

    expect(request).not.toHaveBeenCalled();
    expect(received).toEqual([refused("consent_missing")]);
  });

  it.each([
    ["a test in the cloud", test, cloud, 60_000],
    ["a test on this computer", test, { ...cloud, isLoopback: true }, 120_000],
  ])("when time is up: %s", async (_name, message, destination, limitMs) => {
    destinationOf.mockResolvedValue(destination);
    const { signal, received } = await start(message);
    await vi.advanceTimersByTimeAsync(limitMs - 1);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(signal.aborted).toBe(true);
    expect(received.at(-1)).toEqual(
      failed({ code: "E4", reason: "time_limit", provider: "openai" }),
    );
    expect(outcomes()).toEqual(["E4"]);
  });

  it("when the storage never answers, so that the job does not keep its place", async () => {
    destinationOf.mockReturnValue(new Promise(() => {}));
    const { received } = open();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(received.at(-1)).toEqual(failed({ code: "E4", reason: "time_limit" }));
    expect(outcomes()).toEqual(["E4"]);
  });

  it("counts the time from the start, also what the first check takes", async () => {
    request.mockImplementation(hang);
    destinationOf.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve(cloud), 50_000)),
    );
    const { received } = open();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(outcomes()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(received.at(-1)).toMatchObject({ type: "error", error: { code: "E4" } });
  });

  it("a draft has the time limit of a draft", async () => {
    const drafting: JobHandlers = {
      draft: async (_call, { send }) => {
        await send(request);
        throw new Error("not reached");
      },
    };
    request.mockImplementation(hang);
    const { received } = open(draft, runnerWith(drafting));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(received.at(-1)).toEqual(
      failed({ code: "E4", reason: "time_limit", provider: "openai" }),
    );
  });

  it("does not wait for a feature that ignores it, and lets it report and send nothing more", async () => {
    let context: JobContext | undefined;
    const deaf: JobHandlers = {
      test: (_call, own) => {
        context = own;
        return new Promise(() => {});
      },
    };
    const { received } = open(test, runnerWith(deaf));
    await vi.advanceTimersByTimeAsync(60_000);
    const count = received.length;
    context?.report({ type: "progress", step: "testing" });

    await expect(context?.send(request)).rejects.toBeInstanceOf(AppFailure);
    expect(received).toHaveLength(count);
    expect(request).not.toHaveBeenCalled();
    expect(outcomes()).toEqual(["E4"]);
  });

  it("sends no result that comes after the stop", async () => {
    let finish = () => {};
    const late: JobHandlers = {
      test: () => new Promise((resolve) => (finish = () => resolve(testDone))),
    };
    const own = runnerWith(late);
    const { received } = open(test, own);
    await settle();
    recheckJob.mockResolvedValue("consent_missing");
    await own.recheck();
    finish();
    await settle();

    expect(received).toEqual([refused("consent_missing")]);
  });

  it("a screen that is gone when the error comes does not keep the end from being published", async () => {
    const { screen } = await start();
    recheckJob.mockResolvedValue("consent_missing");
    await runner.recheck();
    screen.disconnect();
    await settle();

    expect(outcomes()).toEqual(["consent_missing"]);
  });

  it("a screen that is gone before the gate refuses is no fault", async () => {
    const error = { code: "policy", reason: "consent_missing" };
    admitJob.mockResolvedValue({ ok: false, error });
    const { screen, received } = open();
    screen.disconnect();
    await settle();

    expect(received).toEqual([]);
  });

  it("ends what is still open after the answer", async () => {
    let left: AbortSignal | undefined;
    const careless: JobHandlers = {
      test: (_call, { signal }) => {
        left = signal;
        return Promise.resolve(testDone);
      },
    };
    open(test, runnerWith(careless));
    await settle();

    expect(left?.aborted).toBe(true);
  });
});

describe("one call of a research job", () => {
  const timeUp = { code: "E4", reason: "time_limit", provider: "openai" } as const;

  it.each([
    ["stops when told to", hang],
    ["ignores the signal", () => new Promise<void>(() => {})],
  ])("has its own limit, for a provider that %s", async (_name, provider) => {
    request.mockImplementation(provider);
    const { received } = open(claimIn(1));
    await vi.advanceTimersByTimeAsync(RESEARCH_CALL_MS - 1);
    expect(request.mock.lastCall?.[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(request.mock.lastCall?.[0].aborted).toBe(true);
    expect(received.at(-1)).toEqual(failed(timeUp));
  });

  it("leaves the job running, and the whole job ends at its own limit", async () => {
    request.mockImplementation(hang);
    const errors: unknown[] = [];
    const patient: JobHandlers = {
      "check-claim": async (_call, { send }) => {
        await send(request).catch((error: unknown) => errors.push(error));
        await send(request).catch((error: unknown) => errors.push(error));
        return new Promise(() => {});
      },
    };
    const { received } = open(claimIn(1), runnerWith(patient));
    await vi.advanceTimersByTimeAsync(2 * RESEARCH_CALL_MS - 1);
    expect(errors).toEqual([new AppFailure(timeUp)]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(outcomes()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(received.at(-1)).toEqual(failed(timeUp));
  });

  it("leaves no timer behind", async () => {
    open(claimIn(1));
    await settle();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("heartbeat", () => {
  const beats = (received: JobEvent[]) =>
    received.filter(({ type }) => type === "heartbeat").length;

  it("goes out every 20 seconds while the job runs, and not after it", async () => {
    let finish = () => {};
    request.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { received } = open();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS - 1);
    expect(beats(received)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(beats(received)).toBe(1);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    expect(beats(received)).toBe(2);

    finish();
    await vi.advanceTimersByTimeAsync(10 * HEARTBEAT_MS);
    expect(beats(received)).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("there is none on an open port without a job", async () => {
    const { worker, screen } = createFakePort();
    const heard = vi.fn();
    screen.onMessage.addListener(heard);
    runner.accept(worker);
    await vi.advanceTimersByTimeAsync(10 * HEARTBEAT_MS);

    expect(heard).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a job that fails", () => {
  const failWith = async (error: unknown) => {
    const { received } = open(test, runnerWith({ test: () => Promise.reject(error as Error) }));
    await settle();
    return received;
  };

  it("passes on a known error", async () => {
    const error: AppError = { code: "E1", reason: "invalid_key", provider: "openai" };

    expect(await failWith(new AppFailure(error))).toEqual([failed(error)]);
    expect(outcomes()).toEqual(["E1"]);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ code: "E1" }));
  });

  it("does not pass on any other text", async () => {
    const received = await failWith(new Error(PRIVATE_TEXT));

    expect(received).toEqual([failed({ code: "E9", reason: "internal_error" })]);
  });

  it("is never tried again", async () => {
    request.mockRejectedValue(new AppFailure({ code: "E6", reason: "unavailable" }));
    open();
    await vi.advanceTimersByTimeAsync(3_600_000);

    expect(request).toHaveBeenCalledOnce();
    expect(outcomes()).toEqual(["E6"]);
  });

  it.each([
    ["breaks the contract", { ...testDone, key: PRIVATE_TEXT }],
    ["belongs to another kind of job", claimDone],
  ])("a result that %s is not sent", async (_name, result) => {
    const own = runnerWith({ test: () => Promise.resolve(result as typeof testDone) });
    const { received } = open(test, own);
    await settle();

    expect(received).toEqual([failed({ code: "E9", reason: "invalid_answer" })]);
    expect(outcomes()).toEqual(["E9"]);
  });

  it("a report that breaks the contract is not sent", async () => {
    const own = runnerWith({
      test: (_call, { report }) => {
        report({ type: "progress", step: PRIVATE_TEXT as "testing" });
        return Promise.resolve(testDone);
      },
    });
    const { received } = open(test, own);
    await settle();

    expect(received).toEqual([failed({ code: "E9", reason: "invalid_answer" })]);
  });
});

describe("joinJobs", () => {
  it("joins the jobs of all features and refuses two for one kind", () => {
    const { test: one, "check-claim": other } = sending;
    expect(joinJobs([{ test: one! }, {}, { "check-claim": other! }])).toEqual(sending);
    expect(() => joinJobs([{ test: one! }, { test: one! }])).toThrow("Two features run test");
  });
});
