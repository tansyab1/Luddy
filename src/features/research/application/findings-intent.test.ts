import { beforeEach, describe, expect, it } from "vitest";
import type { ResearchResult, Workspace } from "@/shared/messaging/contracts";
import { createSessionStore, type SessionStore } from "@/shared/storage/session-store";
import { post } from "../../../../tests/setup/research-job";
import { CLAIMS, claimsOnly, searchResult } from "../../../../tests/setup/research-results";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import { createFindingsIntent } from "./findings-intent";

const TAB = 7;
const wanted = {
  tabId: TAB,
  researchId: "research-1",
  claimIds: ["two", "one"],
  includeLinks: true,
};
const REFUSED = { error: { code: "policy", reason: "invalid_request" } };

const workspaceOf = (research: ResearchResult | null): Workspace => ({
  ...{ task: "comment", source: post, draftSet: null, research },
});

const { supported, disputed, insufficient, nothing, notChecked } = CLAIMS;
/** A result holds five claims at most. */
const RESULT = searchResult([supported, disputed, insufficient, nothing, notChecked]);

let session: SessionStore;
let storedKeys: () => readonly string[];
const store = (workspace: Workspace, tabId = TAB) => session.saveWorkspace(tabId, workspace);
const create = (change: Partial<typeof wanted> = {}) =>
  createFindingsIntent(session)({ ...wanted, ...change });

beforeEach(async () => {
  const { area, contents } = createFakeSessionArea();
  storedKeys = () => Object.keys(contents());
  session = createSessionStore(area);
  await store(workspaceOf(RESULT));
});

describe("an intent to draft with findings (AC-027c)", () => {
  it("is stored for its tab and names the claims, never their words", async () => {
    const intentId = await create();
    expect(await session.takeIntent(TAB, intentId)).toEqual({
      ...{ intentId, researchId: "research-1", claimIds: ["two", "one"], includeLinks: true },
    });
  });

  it("is a new one each time, and the last one counts", async () => {
    const [first, second] = [await create(), await create()];
    expect(first).not.toBe(second);
    expect(await session.takeIntent(TAB, first)).toBeNull();
  });

  it("takes a claim that the pages did not settle, because it has a source", async () => {
    await expect(create({ claimIds: ["four"] })).resolves.toEqual(expect.any(String));
  });

  it.each([
    ["another tab", { tabId: TAB + 1 }],
    ["another research", { researchId: "research-2" }],
    ["an unknown claim", { claimIds: ["one", "seven"] }],
    ["a claim whose search found nothing", { claimIds: ["five"] }],
    ["a claim that was not checked", { claimIds: ["one", "six"] }],
  ])("is refused for %s, and nothing is stored", async (_name, change) => {
    await expect(create(change)).rejects.toMatchObject(REFUSED);
    expect(storedKeys().toSorted()).toEqual(["workspace-order", `workspace:${TAB}`]);
  });

  it("is refused if the tab has no research, or claims without a search", async () => {
    for (const research of [null, claimsOnly()]) {
      await store(workspaceOf(research));
      await expect(create({ claimIds: ["one"] })).rejects.toMatchObject(REFUSED);
    }
  });

  it("a claim that was checked alone can be used afterwards", async () => {
    await expect(create({ claimIds: ["six"] })).rejects.toMatchObject(REFUSED);
    await store(workspaceOf(searchResult([{ ...CLAIMS.supported, claimId: "six" }])));
    await expect(create({ claimIds: ["six"] })).resolves.toEqual(expect.any(String));
  });
});
