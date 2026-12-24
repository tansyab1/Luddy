/** Research with a search: steps 2 and 3 for each claim (T-049). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RESEARCH_JOB_TIMEOUT_MS } from "@/shared/config/limits";
import type { JobDestination } from "@/shared/messaging/jobs";
import { AppFailure, type ErrorCode } from "@/shared/messaging/errors";
import {
  access,
  analysisOf,
  answer,
  answerAll,
  base,
  confirmed,
  context,
  evidenceFor,
  generate,
  job,
  lend,
  lendServiceKey,
  post,
  prepareResearchJob,
  readNoticeAcceptedFor,
  report,
  search,
  send,
  sentRequest,
  serviceSearch,
  store,
  storedWorkspace,
  TAB,
} from "../../../../tests/setup/research-job";
import { createResearchJobs } from "./research-jobs";

const run = () =>
  createResearchJobs(access()).research(
    {
      from: "panel",
      tabId: TAB,
      request: { ...base, kind: "research", mode: "search", source: post },
    },
    context(),
  );
const statusesOf = ({ research }: Awaited<ReturnType<typeof run>>) =>
  research.claims.map(({ status }) => status);
const failure = (code: ErrorCode, reason = "made_up") => new AppFailure({ code, reason });
const claimEvents = () =>
  report.mock.calls
    .map(([event]) => event as { type: string; claim?: { text: string } })
    .filter(({ type }) => type === "claim");
const to = (change: Partial<JobDestination>) => {
  job.to = { ...confirmed, ...change };
};
/** The place in the list of the claim that a request is about. */
const numberOf = (text: string) => Number(/\d+/.exec(text)?.[0]);

beforeEach(() => {
  prepareResearchJob();
  answerAll(5);
});
afterEach(() => void vi.useRealTimers());

describe("five claims", () => {
  it("with native search take 11 AI requests, and the searches are the reported ones", async () => {
    const { research } = await run();

    expect(research).toMatchObject({ mode: "search", usage: { aiRequests: 11, searches: 10 } });
    expect(generate).toHaveBeenCalledTimes(6);
    expect(search).toHaveBeenCalledTimes(5);
    expect(send).toHaveBeenCalledTimes(11);
    expect(serviceSearch).not.toHaveBeenCalled();
  });

  it("with a service take 6 AI requests and 5 searches", async () => {
    to({ searchSource: "tavily" });
    const { research } = await run();

    expect(research.usage).toEqual({ aiRequests: 6, searches: 5 });
    expect(serviceSearch).toHaveBeenCalledTimes(5);
    expect(search).not.toHaveBeenCalled();
  });

  it("each have their own search, reason and source (AC-012a)", async () => {
    const { research } = await run();

    expect(research.claims).toEqual(
      [1, 2, 3, 4, 5].map((number) => ({
        claimId: expect.any(String) as string,
        text: `Claim ${number}.`,
        status: "supported",
        summarisedBy: null,
        reason: "The page says so.",
        sources: [
          {
            sourceId: "s1",
            title: `About Claim ${number}.`,
            url: `https://news.example/Claim%20${number}.`,
            date: "2025-04-30",
          },
        ],
      })),
    );
    expect(
      search.mock.calls.map(([query]) => query).sort((a, b) => a.claim.localeCompare(b.claim)),
    ).toEqual(
      [1, 2, 3, 4, 5].map((number) => ({ claim: `Claim ${number}.`, query: `query ${number}` })),
    );
  });

  it("are sent one by one, and stored in the order of the text", async () => {
    const { research } = await run();

    expect(claimEvents()).toHaveLength(5);
    expect(research.claims.map(({ text }) => numberOf(text))).toEqual([1, 2, 3, 4, 5]);
    expect((await storedWorkspace())?.research).toEqual(research);
  });

  it("tell the steps in words", async () => {
    await run();
    const steps = report.mock.calls
      .map(([event]) => event as { type: string; step?: string; done?: number; total?: number })
      .filter(({ type }) => type === "progress")
      .map(({ step, done, total }) => [step, done, total]);

    expect(steps.slice(0, 3)).toEqual([
      ["reading", undefined, undefined],
      ["finding-claims", undefined, undefined],
      ["searching", undefined, undefined],
    ]);
    expect(steps.slice(3)).toEqual([1, 2, 3, 4, 5].map((done) => ["comparing", done, 5]));
  });

  it.each([
    [false, 3],
    [true, 1],
  ])("on this computer: %s, are checked %i at once", async (isLoopback, atOnce) => {
    to({ isLoopback });
    let running = 0;
    let most = 0;
    search.mockImplementation(async ({ claim }) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return evidenceFor(claim);
    });
    await run();

    expect(most).toBe(atOnce);
  });
});

describe("the search", () => {
  it("text without a claim is not searched for (AC-011b)", async () => {
    answerAll(0);
    const { research } = await run();

    expect(research).toMatchObject({
      mode: "search",
      claims: [],
      usage: { aiRequests: 1, searches: 0 },
    });
    expect(search).not.toHaveBeenCalled();
  });

  it("a claim without a page is insufficient, and is not compared (AC-012b)", async () => {
    answerAll(1);
    search.mockResolvedValue({ pages: [], searches: 1, summarisedBy: null });
    const { research } = await run();

    expect(research.claims).toMatchObject([{ status: "insufficient", sources: [] }]);
    expect(generate).toHaveBeenCalledOnce();
  });

  it("the number is not known if one search did not report it", async () => {
    answerAll(2);
    search.mockResolvedValueOnce({ ...evidenceFor("Claim 1."), searches: null });

    expect((await run()).research.usage).toEqual({ aiRequests: 5, searches: null });
  });

  it("goes to the provider with its key, and to a service with the key of that service", async () => {
    answerAll(1);
    await run();
    expect(search.mock.lastCall?.[1]).toMatchObject({
      model: "model-a",
      withKey: "the key lender",
    });
    expect(lend).toHaveBeenCalledWith("openai");

    to({ searchSource: "tavily" });
    await run();
    expect(serviceSearch.mock.lastCall?.[1]).toEqual({
      signal: expect.any(AbortSignal) as AbortSignal,
      withKey: "the lender of the service's key",
    });
    expect(lendServiceKey).toHaveBeenCalledExactlyOnceWith("tavily");
  });

  it("without a search source there are only claims (R-015)", async () => {
    to({ searchSource: "none" });
    const { research } = await run();

    expect(research).toMatchObject({
      mode: "claims-only",
      searchFailed: false,
      usage: { aiRequests: 1, searches: 0 },
    });
    expect(readNoticeAcceptedFor).not.toHaveBeenCalled();
  });
});

describe("the notice (AC-014e)", () => {
  const notice = { error: { code: "policy", reason: "notice_needed" } };

  it.each([
    ["nothing", null],
    ["another service", "tavily"],
    ["the search of another provider", "anthropic"],
  ] as const)(
    "a search is refused if it was accepted for %s, and nothing is sent",
    async (_name, source) => {
      readNoticeAcceptedFor.mockResolvedValue(source);

      await expect(run()).rejects.toMatchObject(notice);
      expect(generate).not.toHaveBeenCalled();
      expect(search).not.toHaveBeenCalled();
    },
  );

  it("is looked at before every request", async () => {
    readNoticeAcceptedFor.mockResolvedValueOnce("openai").mockResolvedValue(null);

    await expect(run()).rejects.toMatchObject(notice);
    expect(generate).toHaveBeenCalledOnce();
    expect(search).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });
});

describe("a search that fails", () => {
  it.each(["E1", "E3", "E6", "E7", "E13"] as const)(
    "%s becomes claims only, and no second search is tried (AC-014d)",
    async (code) => {
      search.mockRejectedValue(failure(code));
      const { research } = await run();

      expect(research).toMatchObject({ mode: "claims-only", searchFailed: true });
      expect(statusesOf({ kind: "research", research })).toEqual(Array(5).fill("not-verified"));
      expect(search).toHaveBeenCalledOnce();
      expect(claimEvents()).toEqual([]);
    },
  );

  it("a search tool that is switched off for the account is not tried again either", async () => {
    search.mockRejectedValue(failure("E9", "unexpected_status"));

    expect((await run()).research).toMatchObject({ searchFailed: true });
    expect(search).toHaveBeenCalledOnce();
  });

  it("later keeps the claims that were checked before", async () => {
    search.mockImplementation(({ claim }) =>
      numberOf(claim) === 1 ? Promise.resolve(evidenceFor(claim)) : Promise.reject(failure("E3")),
    );
    const { research } = await run();

    expect(statusesOf({ kind: "research", research })).toEqual([
      "supported",
      ...Array<string>(4).fill("not-checked"),
    ]);
    expect(search.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe("one claim that fails", () => {
  it.each([
    ["its search", "E9"],
    ["the time of its search", "E4"],
  ] as const)("in %s does not stop the others", async (_name, code) => {
    search.mockImplementation(({ claim }) =>
      numberOf(claim) === 1 ? Promise.reject(failure(code)) : Promise.resolve(evidenceFor(claim)),
    );

    expect(statusesOf(await run())).toEqual(["not-checked", ...Array<string>(4).fill("supported")]);
    expect(claimEvents()).toHaveLength(4);
  });

  it("in its comparison does not stop the others", async () => {
    generate.mockImplementation((request) => {
      if (request.answer.name === "analysis") return Promise.resolve(answer(analysisOf(3)));
      return Promise.resolve(
        request.input.includes('"claim":"Claim 2."')
          ? answer("nonsense")
          : answer({ status: "disputed", reason: "It differs.", source_ids: ["s1"] }),
      );
    });

    expect(statusesOf(await run())).toEqual(["disputed", "not-checked", "disputed"]);
  });

  it("an error that is not one of Luddy's stops only that claim", async () => {
    answerAll(2);
    search.mockRejectedValueOnce(new TypeError("made up"));

    expect(statusesOf(await run())).toEqual(["not-checked", "supported"]);
  });
});

describe("the end of the job", () => {
  const never = () => new Promise<never>(() => {});

  it("keeps what is finished before the time limit, and stores it (AC-014f)", async () => {
    vi.useFakeTimers();
    search.mockImplementation(({ claim }) =>
      numberOf(claim) <= 3 ? Promise.resolve(evidenceFor(claim)) : never(),
    );
    const work = run();
    await vi.advanceTimersByTimeAsync(RESEARCH_JOB_TIMEOUT_MS - 1);
    const { research } = await work;

    expect(research.mode).toBe("search");
    expect(statusesOf({ kind: "research", research })).toEqual([
      ...Array<string>(3).fill("supported"),
      ...Array<string>(2).fill("not-checked"),
    ]);
    expect(search.mock.lastCall?.[1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    expect((await storedWorkspace())?.research).toEqual(research);
  });

  it("without a finished claim is not called a failed search", async () => {
    vi.useFakeTimers();
    search.mockImplementation(never);
    const work = run();
    await vi.advanceTimersByTimeAsync(RESEARCH_JOB_TIMEOUT_MS - 1);

    expect(statusesOf(await work)).toEqual(Array(5).fill("not-checked"));
    expect(search).toHaveBeenCalledOnce();
  });

  it("cancel ends it, stores nothing and starts nothing new", async () => {
    const reason = new Error("cancelled");
    search.mockImplementation(
      (_query, { signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason as Error));
        }),
    );
    const work = run();
    await vi.waitFor(() => expect(search).toHaveBeenCalledOnce());
    job.controller.abort(reason);

    await expect(work).rejects.toBe(reason);
    expect(search).toHaveBeenCalledOnce();
    expect(store).not.toHaveBeenCalled();
  });

  it("consent that is taken back in the middle ends the whole job", async () => {
    const refusal = new AppFailure({ code: "policy", reason: "consent_missing" });
    search.mockImplementationOnce(({ claim }) => {
      send.mockRejectedValue(refusal);
      return Promise.resolve(evidenceFor(claim));
    });

    await expect(run()).rejects.toBe(refusal);
    expect(store).not.toHaveBeenCalled();
  });
});

it("the comparison gets the evidence of its own claim only", async () => {
  answerAll(2);
  await run();
  const inputs = [1, 2].map((index) => sentRequest(index).input).sort();

  expect(inputs[0]).toContain("Words about Claim 1.");
  expect(inputs[0]).not.toContain("Claim 2.");
  expect(inputs.join()).not.toContain(post.text);
});
