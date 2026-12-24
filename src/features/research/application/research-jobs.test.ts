import { beforeEach, describe, expect, it } from "vitest";
import { AppFailure } from "@/shared/messaging/errors";
import type { PostContext } from "@/shared/messaging/contracts";
import {
  access,
  analysisOf,
  answer,
  base,
  context,
  contextTokensOf,
  draftsWith,
  generate,
  lend,
  post,
  prepareResearchJob,
  report,
  send,
  sentRequest,
  setup,
  store,
  storedWorkspace,
  TAB,
} from "../../../../tests/setup/research-job";
import { createResearchJobs } from "./research-jobs";

const research = (source = post, extra: { isPartKnown?: boolean; replaces?: string } = {}) =>
  createResearchJobs(access()).research(
    {
      from: "panel",
      tabId: TAB,
      request: { ...base, kind: "research", mode: "claims-only", source, ...extra },
    },
    context(),
  );

beforeEach(() => {
  prepareResearchJob();
  generate.mockResolvedValue(answer(analysisOf(2)));
});

describe("research without a search", () => {
  it("lists claims without a verdict, after one request (AC-014b, AC-015a)", async () => {
    const { research: found } = await research();

    expect(found).toEqual({
      mode: "claims-only",
      researchId: expect.any(String) as string,
      summary: "The post compares teams.",
      opinions: ["I like small teams."],
      claims: [1, 2].map((number) => ({
        claimId: expect.any(String) as string,
        text: `Claim ${number}.`,
        query: `query ${number}`,
        status: "not-verified",
      })),
      inputShortened: false,
      searchFailed: false,
      usage: { aiRequests: 1, searches: 0 },
    });
    expect(new Set(found.claims.map(({ claimId }) => claimId)).size).toBe(2);
    expect(send).toHaveBeenCalledOnce();
    expect(generate).toHaveBeenCalledOnce();
  });

  it("a verdict that the model adds is not taken over (AC-015b)", async () => {
    const claim = {
      text: "Claim.",
      query: "query",
      status: "supported",
      sources: [{ url: "https://invented.example" }],
    };
    generate.mockResolvedValue(answer({ ...analysisOf(0), claims: [claim] }));

    expect(JSON.stringify(await research())).not.toMatch(/supported|invented/);
  });

  it("tells each step, and the summary before the result", async () => {
    await research();

    expect(report.mock.calls.map(([event]) => event as unknown)).toEqual([
      { type: "progress", step: "reading" },
      { type: "progress", step: "finding-claims" },
      {
        type: "summary",
        summary: "The post compares teams.",
        opinions: ["I like small teams."],
        claimCount: 2,
      },
    ]);
  });

  it("text without a claim gives the summary and the opinions (AC-011b)", async () => {
    generate.mockResolvedValue(answer(analysisOf(0)));

    expect((await research()).research).toMatchObject({
      summary: "The post compares teams.",
      opinions: ["I like small teams."],
      claims: [],
    });
    expect(generate).toHaveBeenCalledOnce();
  });

  it.each([
    ["is not JSON", "no JSON", "not_json"],
    ["has no summary", JSON.stringify({ claims: [], opinions: [] }), "wrong_shape"],
  ])("an answer that %s is E9, and shows nothing (AC-011c)", async (_name, text, reason) => {
    generate.mockResolvedValue({ text, stopReason: "complete" });

    await expect(research()).rejects.toMatchObject({
      error: { code: "E9", reason, provider: "openai" },
    });
    expect(generate).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalledWith(expect.objectContaining({ type: "summary" }));
    expect(store).not.toHaveBeenCalled();
  });

  it("asks the place that the runner has confirmed, with the key for it", async () => {
    await research();

    expect(generate.mock.lastCall?.[1]).toMatchObject({
      model: "model-a",
      baseUrl: "https://confirmed.invalid/v1",
      withKey: "the key lender",
    });
    expect(lend).toHaveBeenCalledExactlyOnceWith("openai");
  });

  it("sends the post alone: no comment, no target, no voice", async () => {
    const source: PostContext = {
      ...post,
      target: { role: "Commenter", text: "The answered comment." },
      comments: [{ role: "Commenter 2", text: "Another comment." }],
    };
    await research(source);

    expect(JSON.parse(sentRequest().input)).toEqual({ text: post.text });
    expect(sentRequest().instructions).not.toMatch(/voice|expertise|sample/i);
  });
});

describe("text that is too long", () => {
  const long = { ...post, text: "Many words. ".repeat(1_000) };
  beforeEach(() => void contextTokensOf.mockResolvedValue(4_096));

  it("is not sent if the user does not know that a part is left out", async () => {
    await expect(research(long)).rejects.toMatchObject({
      error: { code: "E14", reason: "text_too_long" },
    });
    expect(generate).not.toHaveBeenCalled();
  });

  it("is cut once the user knows, and the result says so", async () => {
    const { research: found } = await research(long, { isPartKnown: true });

    expect(found.inputShortened).toBe(true);
    const { text } = JSON.parse(sentRequest().input) as { text: string };
    expect(long.text.startsWith(text.slice(0, 100))).toBe(true);
    expect(text.length).toBeLessThan(long.text.length);
  });

  it("text that was already incomplete is marked too", async () => {
    const { research: found } = await research({ ...post, isShortened: true });

    expect(found.inputShortened).toBe(true);
  });
});

describe("what the tab keeps", () => {
  it("the result, with the text that it is about", async () => {
    const { research: found } = await research();

    expect(await storedWorkspace()).toEqual({
      task: "comment",
      source: post,
      draftSet: null,
      research: found,
    });
  });

  it("a new result is about the text of the tab, not about the one before (M3)", async () => {
    await setup.session.saveWorkspace(TAB, {
      ...{ task: "comment", source: post, draftSet: null, research: null },
      researchSource: { ...post, text: "An older post." },
    });
    await research();
    expect(await storedWorkspace()).toMatchObject({
      source: post,
      research: { mode: "claims-only" },
    });
    expect(await storedWorkspace()).not.toHaveProperty("researchSource");
  });

  it("drafts for the same text stay", async () => {
    const draftSet = draftsWith("My own words.");
    await setup.session.saveWorkspace(TAB, {
      task: "comment",
      source: post,
      draftSet,
      research: null,
    });
    const { research: found } = await research();

    expect(await storedWorkspace()).toMatchObject({ draftSet, research: found });
  });

  it("drafts for another text go, if nobody has edited them", async () => {
    await setup.session.saveWorkspace(TAB, {
      task: "comment",
      source: { ...post, text: "Another post." },
      draftSet: draftsWith(null),
      research: null,
    });
    await research();

    expect(await storedWorkspace()).toMatchObject({ source: post, draftSet: null });
  });

  it("edited drafts for another text are not lost, and nothing is sent", async () => {
    const draftSet = draftsWith("My own words.");
    await setup.session.saveWorkspace(TAB, {
      task: "comment",
      source: { ...post, text: "Another post." },
      draftSet,
      research: null,
    });

    await expect(research()).rejects.toMatchObject({
      error: { code: "E9", reason: "edited_drafts" },
    });
    expect(generate).not.toHaveBeenCalled();
    expect(await storedWorkspace()).toMatchObject({ draftSet });
  });

  it("edited drafts that the user gives up go with the result, and not before", async () => {
    const draftSet = draftsWith("My own words.");
    const workspace = {
      task: "comment",
      source: { ...post, text: "Another post." },
      draftSet,
      research: null,
    } as const;
    await setup.session.saveWorkspace(TAB, workspace);
    generate.mockRejectedValueOnce(new AppFailure({ code: "E6", reason: "made_up" }));
    await expect(research(post, { replaces: draftSet.setId })).rejects.toBeInstanceOf(AppFailure);
    expect(await storedWorkspace()).toEqual(workspace);

    await research(post, { replaces: draftSet.setId });
    expect(await storedWorkspace()).toMatchObject({ source: post, draftSet: null });
  });

  it("another set of edited drafts than the one given up is not lost", async () => {
    await setup.session.saveWorkspace(TAB, {
      task: "comment",
      source: { ...post, text: "Another post." },
      draftSet: draftsWith("My own words."),
      research: null,
    });

    await expect(research(post, { replaces: "an-older-set" })).rejects.toMatchObject({
      error: { reason: "edited_drafts" },
    });
  });

  it("drafts that were edited while the request ran are not lost either", async () => {
    generate.mockImplementation(async () => {
      await setup.session.saveWorkspace(TAB, {
        task: "comment",
        source: { ...post, text: "Another post." },
        draftSet: draftsWith("My own words."),
        research: null,
      });
      return answer(analysisOf(1));
    });

    await expect(research()).rejects.toMatchObject({ error: { reason: "edited_drafts" } });
    expect(await storedWorkspace()).toMatchObject({ source: { text: "Another post." } });
  });

  it("an edit that comes while the result is stored is kept too", async () => {
    const draftSet = draftsWith(null);
    await setup.session.saveWorkspace(TAB, {
      task: "comment",
      source: post,
      draftSet,
      research: null,
    });
    const edit = { setId: "set-1", draftId: "insight", text: "My own words." };
    let isEdited: Promise<boolean> = Promise.resolve(false);
    store.mockImplementation((write: () => Promise<void>) => {
      const writing = write();
      isEdited = setup.session.saveEdit(TAB, edit);
      return writing;
    });
    await research();

    expect(await isEdited).toBe(true);
    const workspace = await storedWorkspace();
    expect(workspace?.research?.mode).toBe("claims-only");
    expect(workspace?.draftSet?.drafts[0]?.editedText).toBe("My own words.");
  });

  it("a comment can be researched when the post is not visible", async () => {
    const source: PostContext = {
      ...post,
      text: "",
      target: { role: "Commenter 2", text: "A claim in a comment." },
    };
    await research(source);

    expect(JSON.parse(sentRequest().input)).toEqual({ text: "A claim in a comment." });
    expect(await storedWorkspace()).toMatchObject({ task: "reply", source });
  });

  it("text that waited for this tab is used up", async () => {
    await setup.session.putIncoming(TAB, { tab: "research", source: post });
    await research();

    expect(await setup.session.readIncoming(TAB)).toBeNull();
  });
});
