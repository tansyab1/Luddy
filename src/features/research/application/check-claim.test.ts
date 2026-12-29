/** "Check this claim" for one claim of a stored result (AC-014f). */
import { beforeEach, describe, expect, it } from "vitest";
import type { CheckedClaim, ResearchResult } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import {
  access,
  answerAll,
  base,
  confirmed,
  context,
  evidenceFor,
  generate,
  job,
  post,
  prepareResearchJob,
  readNoticeAcceptedFor,
  search,
  setup,
  store,
  storedWorkspace,
  TAB,
} from "../../../../tests/setup/research-job";
import { createResearchJobs } from "./research-jobs";

const waiting = {
  claimId: "waiting",
  text: "Claim 2.",
  query: "query 2",
  status: "not-checked",
} as const;
const finished = {
  claimId: "finished",
  text: "Claim 1.",
  query: "query 1",
  status: "insufficient" as const,
  sources: [],
} satisfies CheckedClaim;
const stored: ResearchResult = {
  mode: "search",
  researchId: "research-1",
  summary: "A summary.",
  opinions: [],
  inputShortened: false,
  claims: [finished, waiting],
  usage: { aiRequests: 3, searches: 1 },
};
const save = (research: ResearchResult | null) =>
  setup.session.saveWorkspace(TAB, { task: "comment", source: post, draftSet: null, research });
const check = (claimId = "waiting", researchId = "research-1") =>
  createResearchJobs(access())["check-claim"](
    { from: "panel", tabId: TAB, request: { ...base, kind: "check-claim", researchId, claimId } },
    context(),
  );

beforeEach(async () => {
  prepareResearchJob();
  answerAll(0);
  await save(stored);
});

describe("checking one claim", () => {
  it("searches and compares once, and changes only that claim", async () => {
    const { claim, usage, researchId } = await check();

    expect(claim).toMatchObject({ claimId: "waiting", status: "supported" });
    expect({ usage, researchId }).toEqual({
      usage: { aiRequests: 2, searches: 2 },
      researchId: "research-1",
    });
    expect(search).toHaveBeenCalledOnce();
    expect(generate).toHaveBeenCalledOnce();
    expect((await storedWorkspace())?.research).toEqual({
      ...stored,
      claims: [finished, claim],
      usage: { aiRequests: 5, searches: 3 },
    });
  });

  it("the sum of searches is unknown if a part of it is", async () => {
    await save({ ...stored, usage: { aiRequests: 3, searches: null } });
    await check();

    expect((await storedWorkspace())?.research?.usage).toEqual({ aiRequests: 5, searches: null });
  });

  it.each([
    ["that has a result", "finished", "research-1"],
    ["that nobody knows", "other", "research-1"],
    ["of an older research", "waiting", "research-0"],
  ])("a claim %s is refused, and nothing is sent", async (_name, claimId, researchId) => {
    await expect(check(claimId, researchId)).rejects.toMatchObject({
      error: { code: "E9", reason: "unknown_claim" },
    });
    expect(search).not.toHaveBeenCalled();
  });

  it("without a stored result there is nothing to check", async () => {
    await save(null);

    await expect(check()).rejects.toMatchObject({ error: { reason: "unknown_claim" } });
  });

  it("needs the notice", async () => {
    readNoticeAcceptedFor.mockResolvedValue(null);

    await expect(check()).rejects.toMatchObject({ error: { reason: "notice_needed" } });
    expect(search).not.toHaveBeenCalled();
  });

  it("the comparison needs the notice too, if it was taken back during the search", async () => {
    readNoticeAcceptedFor.mockResolvedValueOnce("openai").mockResolvedValue(null);

    await expect(check()).rejects.toMatchObject({ error: { reason: "notice_needed" } });
    expect(search).toHaveBeenCalledOnce();
    expect(generate).not.toHaveBeenCalled();
  });

  it("a result that came from elsewhere meanwhile is not written over", async () => {
    const elsewhere = { ...finished, claimId: "waiting", text: "Claim 2." };
    search.mockImplementationOnce(async () => {
      await save({ ...stored, claims: [finished, elsewhere] });
      return evidenceFor("Claim 2.");
    });

    await expect(check()).rejects.toMatchObject({ error: { reason: "unknown_claim" } });
    expect((await storedWorkspace())?.research?.claims).toEqual([finished, elsewhere]);
  });

  it("needs a search source", async () => {
    job.to = { ...confirmed, searchSource: "none" };

    await expect(check()).rejects.toMatchObject({ error: { code: "E9", reason: "no_search" } });
  });

  it("that fails says why, and the claim stays as it was", async () => {
    search.mockRejectedValue(new AppFailure({ code: "E7", reason: "rate_limit" }));

    await expect(check()).rejects.toMatchObject({ error: { code: "E7" } });
    expect((await storedWorkspace())?.research).toEqual(stored);
    expect(store).not.toHaveBeenCalled();
  });

  it("a result that was discarded meanwhile does not come back", async () => {
    search.mockImplementationOnce(async () => {
      await save({ ...stored, researchId: "research-2" });
      return { pages: [], searches: 1, summarisedBy: null };
    });

    await expect(check()).rejects.toMatchObject({ error: { reason: "unknown_claim" } });
    expect((await storedWorkspace())?.research?.researchId).toBe("research-2");
  });
});
