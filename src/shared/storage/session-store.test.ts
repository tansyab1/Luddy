import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import {
  DIAGNOSTICS_MAX_COUNT,
  PAGE_JOBS_PER_MINUTE_MAX_COUNT,
  WORKSPACES_MAX_COUNT,
} from "@/shared/config/limits";
import type { Uuid } from "@/shared/lib/uuid";
import type { Workspace } from "@/shared/messaging/contracts";
import { StorageError } from "./database";
import { createSessionStore, type Diagnostic, SETUP_OPENINGS_PER_MINUTE } from "./session-store";

const drafts = (["insight", "question", "counterpoint"] as const).map((angle, index) => ({
  draftId: `draft-${index + 1}`,
  angle,
  text: `Made-up draft ${index + 1}`,
  editedText: null,
}));
const workspaceFor = (text: string): Workspace => ({
  task: "comment",
  source: {
    origin: "pasted",
    text,
    target: null,
    comments: [],
    isShortened: false,
    hasMedia: false,
  },
  draftSet: { setId: "set-1", isUsed: false, drafts },
  research: null,
});
const intent = {
  intentId: "intent-1",
  researchId: "research-1",
  claimIds: ["claim-1"],
  includeLinks: true,
};
const diagnostic: Diagnostic = {
  event: "job_finished",
  requestId: "6f0e2a4c-93d1-4c58-8a77-0d5b1c2e3f40",
  providerType: "openai",
  code: "E7",
  status: 429,
  durationMs: 1200,
};

let session = createFakeSessionArea();
let store = createSessionStore(session.area);
const textOf = async (tabId: number) => {
  const read = await store.readWorkspace(tabId);
  return read.status === "ok" ? read.value.source.text : read.status;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T10:00:00.000Z") });
  session = createFakeSessionArea();
  store = createSessionStore(session.area);
});
afterEach(() => vi.useRealTimers());

describe("what the pages of the tabs are", () => {
  it("says whether something has changed, and forgets the oldest", async () => {
    expect(await store.readPageState(1)).toBeNull();
    expect(await store.putPageState(1, "unrecognised")).toBe(true);
    expect(await store.putPageState(1, "unrecognised")).toBe(false);
    expect(await store.readPageState(1)).toBe("unrecognised");
    expect(await store.putPageState(1, "supported")).toBe(true);
    for (let tabId = 2; tabId <= WORKSPACES_MAX_COUNT + 1; tabId += 1) {
      await store.putPageState(tabId, "supported");
    }
    expect(await store.readPageState(1)).toBeNull();
    expect(await store.readPageState(2)).toBe("supported");
  });

  it("a damaged list counts as nothing known", async () => {
    await session.area.set({ "page-states": "damaged" });
    expect(await store.readPageState(1)).toBeNull();
    expect(await store.putPageState(1, "supported")).toBe(true);
  });
});

describe("workspaces", () => {
  it("each tab has its own, also after the worker started again", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));
    await store.saveWorkspace(2, workspaceFor("two"));
    store = createSessionStore(session.area);

    expect(await store.readWorkspace(1)).toEqual({ status: "ok", value: workspaceFor("one") });
    expect(await textOf(2)).toBe("two");
    expect(await textOf(3)).toBe("missing");
  });

  it("the 21st removes the oldest one (AC-033c)", async () => {
    const tabs = Array.from({ length: WORKSPACES_MAX_COUNT + 1 }, (_, index) => index + 1);
    await Promise.all(tabs.map((tabId) => store.saveWorkspace(tabId, workspaceFor(`${tabId}`))));

    expect(await textOf(1)).toBe("missing");
    expect(await Promise.all(tabs.slice(1).map(textOf))).toEqual(tabs.slice(1).map(String));
  });

  it("the oldest is the one that was not changed for the longest time", async () => {
    const tabs = Array.from({ length: WORKSPACES_MAX_COUNT }, (_, index) => index + 1);
    for (const tabId of tabs) await store.saveWorkspace(tabId, workspaceFor("first"));
    await store.saveWorkspace(1, workspaceFor("again"));

    await store.saveWorkspace(99, workspaceFor("new"));

    expect(await textOf(1)).toBe("again");
    expect(await textOf(2)).toBe("missing");
  });

  it("stores an edit and keeps the draft as it was made", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));

    const edit = { setId: "set-1", draftId: "draft-2", text: "Mine: مرحبا 👩🏽‍💻" };

    expect(await store.saveEdit(1, edit)).toBe(true);
    const read = await store.readWorkspace(1);
    expect(read.status === "ok" && read.value.draftSet?.drafts).toEqual([
      drafts[0],
      { ...drafts[1], editedText: edit.text },
      drafts[2],
    ]);
  });

  it("keeps two edits that arrive at the same moment", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));

    await Promise.all([
      store.saveEdit(1, { setId: "set-1", draftId: "draft-1", text: "A" }),
      store.saveEdit(1, { setId: "set-1", draftId: "draft-3", text: "B" }),
    ]);

    const read = await store.readWorkspace(1);
    const edited = read.status === "ok" && read.value.draftSet?.drafts;
    expect(edited && edited.map(({ editedText }) => editedText)).toEqual(["A", null, "B"]);
  });

  it.each([
    ["another tab", 2, "set-1", "draft-1"],
    ["an older set", 1, "set-0", "draft-1"],
    ["an unknown draft", 1, "set-1", "draft-9"],
  ])("refuses an edit for %s", async (_name, tabId, setId, draftId) => {
    await store.saveWorkspace(1, workspaceFor("one"));

    expect(await store.saveEdit(tabId, { setId, draftId, text: "Mine" })).toBe(false);
    expect(await store.readWorkspace(1)).toEqual({ status: "ok", value: workspaceFor("one") });
  });

  it("changes a workspace in one step", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));

    const change = (one: Workspace): Workspace => ({ ...one, task: "reply" });

    expect(await store.updateWorkspace(1, change)).toBe(true);
    expect(await store.readWorkspace(1)).toMatchObject({ value: { task: "reply" } });
    expect(await store.updateWorkspace(2, change)).toBe(false);
  });

  it("what does not fit the contract never replaces what is there", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));
    const wrong = (one: Workspace): Workspace => ({
      ...one,
      source: { ...one.source, text: "x".repeat(50_001) },
    });

    await expect(store.saveWorkspace(1, wrong(workspaceFor("")))).rejects.toThrow(StorageError);
    await expect(store.updateWorkspace(1, wrong)).rejects.toThrow(StorageError);
    await expect(
      store.saveEdit(1, { setId: "set-1", draftId: "draft-1", text: "" }),
    ).rejects.toThrow(StorageError);
    expect(await store.readWorkspace(1)).toEqual({ status: "ok", value: workspaceFor("one") });
  });

  it("saves what is made from the stored one in the same step", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));
    const texts: (string | undefined)[] = [];
    const next = (current: Workspace | null) => {
      texts.push(current?.source.text);
      return workspaceFor(`${current?.source.text ?? "nothing"}, more`);
    };
    await Promise.all([store.saveWorkspace(1, next), store.saveWorkspace(1, next)]);
    await store.saveWorkspace(2, next);

    expect(texts).toEqual(["one", "one, more", undefined]);
    expect(await textOf(1)).toBe("one, more, more");
    expect(await textOf(2)).toBe("nothing, more");
  });

  it("discard removes one, with its waiting draft from findings", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));
    await store.saveWorkspace(2, workspaceFor("two"));
    await store.putIntent(1, intent);

    await store.discardWorkspace(1);

    expect(await textOf(1)).toBe("missing");
    expect(await textOf(2)).toBe("two");
    expect(await store.pendingIntentId(1)).toBeNull();
  });

  it("reports a damaged one and does not change it", async () => {
    await session.area.set({ "workspace:1": { task: "comment" } });

    expect(await store.readWorkspace(1)).toEqual({ status: "unreadable" });
    expect(await store.updateWorkspace(1, (one) => one)).toBe(false);
  });

  it("can still be saved if the list of their order is damaged", async () => {
    await session.area.set({ "workspace-order": "damaged" });

    await store.saveWorkspace(1, workspaceFor("one"));

    expect(await textOf(1)).toBe("one");
  });

  it("is gone when Chrome closes", async () => {
    await store.saveWorkspace(1, workspaceFor("one"));
    session.clear();

    expect(await textOf(1)).toBe("missing");
  });

  it("says nothing about the text when the area is full, and goes on later", async () => {
    session.break();

    const error: unknown = await store
      .saveWorkspace(1, workspaceFor("made-up post"))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(StorageError);
    expect(String(error)).not.toMatch(/made-up/);
    expect(await store.readWorkspace(1)).toEqual({ status: "unreadable" });
  });
});

describe("drafts from findings", () => {
  it("can be used once, by the tab they were made for", async () => {
    await store.putIntent(1, intent);
    expect(await store.pendingIntentId(1)).toBe("intent-1");

    expect(await store.takeIntent(2, "intent-1")).toBeNull();
    expect(await store.takeIntent(1, "intent-2")).toBeNull();
    expect(await store.takeIntent(1, "intent-1")).toEqual(intent);
    expect(await store.takeIntent(1, "intent-1")).toBeNull();
    expect(await store.pendingIntentId(1)).toBeNull();
  });

  it("only one of two requests at the same moment gets it", async () => {
    await store.putIntent(1, intent);

    const taken = await Promise.all([
      store.takeIntent(1, "intent-1"),
      store.takeIntent(1, "intent-1"),
    ]);

    expect(taken.filter((one) => one !== null)).toHaveLength(1);
  });

  it("a damaged one cannot be used", async () => {
    await session.area.set({ "intent:1": { intentId: "intent-1" } });

    expect(await store.takeIntent(1, "intent-1")).toBeNull();
  });
});

describe("text that waits for the panel", () => {
  const { source } = workspaceFor("A selected text");
  const waiting = async (tabId: number) => (await store.readIncoming(tabId))?.source?.text ?? null;

  it("stands beside the work of its tab, and the newer one replaces the older", async () => {
    await store.saveWorkspace(1, workspaceFor("post 1"));
    await store.putIncoming(1, { tab: "draft", source });
    await store.putIncoming(1, { tab: "research", source: { ...source, text: "Newer" } });

    expect(await store.readIncoming(1)).toMatchObject({ tab: "research" });
    expect(await waiting(1)).toBe("Newer");
    expect(await waiting(2)).toBeNull();
    expect(await textOf(1)).toBe("post 1");
  });

  it("goes when it was used, but not if another one has come since then", async () => {
    await store.putIncoming(1, { tab: "draft", source });
    const first = (await store.readIncoming(1))?.incomingId ?? "";
    await store.putIncoming(1, { tab: "draft", source: { ...source, text: "Newer" } });
    await store.dropIncoming(1, first);
    expect(await waiting(1)).toBe("Newer");

    await store.dropIncoming(1, (await store.readIncoming(1))?.incomingId ?? "");
    expect(await waiting(1)).toBeNull();
  });

  it("goes with the work of the tab, and with the oldest tab when there are too many", async () => {
    await store.putIncoming(1, { tab: "draft", source });
    await store.discardWorkspace(1);
    expect(await waiting(1)).toBeNull();

    for (let tabId = 1; tabId <= WORKSPACES_MAX_COUNT + 1; tabId += 1) {
      await store.putIncoming(tabId, { tab: "draft", source });
    }
    expect(await waiting(1)).toBeNull();
    expect(await waiting(2)).toBe("A selected text");
  });

  it("is nothing if it is damaged", async () => {
    await session.area.set({ "incoming:1": { source: 7 } });
    expect(await store.readIncoming(1)).toBeNull();
  });
});

describe("diagnostics", () => {
  it("keeps the last 50, with their time", async () => {
    const statuses = Array.from({ length: DIAGNOSTICS_MAX_COUNT + 2 }, (_, index) => 200 + index);
    await Promise.all(statuses.map((status) => store.addDiagnostic({ ...diagnostic, status })));

    const entries = await store.readDiagnostics();

    expect(entries.map(({ status }) => status)).toEqual(statuses.slice(2));
    expect(entries[0]).toEqual({ ...diagnostic, status: 202, at: "2026-12-23T10:00:00.000Z" });
  });

  it("cannot be given text: type", () => {
    type Fields = Required<Diagnostic>;

    expectTypeOf<string>().not.toExtend<Fields["event"]>();
    expectTypeOf<string>().not.toExtend<Fields["code"]>();
    expectTypeOf<string>().not.toExtend<Fields["providerType"]>();
    expectTypeOf<Fields["requestId"]>().toEqualTypeOf<Uuid | null>();
    expectTypeOf<Fields["status"]>().toEqualTypeOf<number | null>();
    expectTypeOf<Fields["durationMs"]>().toEqualTypeOf<number | null>();
    expectTypeOf<keyof Fields>().toEqualTypeOf<
      "event" | "requestId" | "providerType" | "code" | "status" | "durationMs"
    >();
  });

  it.each([
    { requestId: "made-up-text-with-dashes" },
    { code: "made up" },
    { event: "made up" },
    { message: "made up" },
    { status: "made up" },
  ])("cannot be given text: at run time, %j", async (change) => {
    const entry = { ...diagnostic, ...change } as unknown as Diagnostic;

    await expect(store.addDiagnostic(entry)).rejects.toThrow(StorageError);
    expect(JSON.stringify(session.contents())).not.toContain("made");
  });

  it("starts a new list if the old one is damaged", async () => {
    await session.area.set({ diagnostics: "damaged" });
    await store.addDiagnostic(diagnostic);

    expect(await store.readDiagnostics()).toHaveLength(1);
  });
});

describe("jobs started by pages", () => {
  const start = async (times: number) => {
    const answers: boolean[] = [];
    for (let index = 0; index < times; index += 1) answers.push(await store.takePageJobSlot());
    return answers;
  };

  it("allows 10 a minute, also when the worker starts again in between", async () => {
    expect(await start(PAGE_JOBS_PER_MINUTE_MAX_COUNT)).not.toContain(false);
    store = createSessionStore(session.area);

    expect(await start(1)).toEqual([false]);
  });

  it("does not let more through at the same moment", async () => {
    const answers = await Promise.all(Array.from({ length: 15 }, () => store.takePageJobSlot()));

    expect(answers.filter(Boolean)).toHaveLength(PAGE_JOBS_PER_MINUTE_MAX_COUNT);
  });

  it("allows the next one a minute after the first", async () => {
    await start(1);
    vi.setSystemTime(Date.now() + 30_000);
    await start(PAGE_JOBS_PER_MINUTE_MAX_COUNT - 1);

    vi.setSystemTime(Date.now() + 29_999);
    expect(await start(1)).toEqual([false]);
    vi.setSystemTime(Date.now() + 1);
    expect(await start(2)).toEqual([true, false]);
  });

  it("a clock that was set back does not lock the user out", async () => {
    await start(PAGE_JOBS_PER_MINUTE_MAX_COUNT);
    vi.setSystemTime(new Date("2026-12-01T10:00:00.000Z"));

    expect(await start(1)).toEqual([true]);
  });

  it("refuses when the count cannot be read", async () => {
    await session.area.set({ "page-jobs": "damaged" });
    expect(await start(1)).toEqual([false]);

    session.break();
    await expect(store.takePageJobSlot()).rejects.toThrow(StorageError);
  });
});

describe("the setup opened by pages", () => {
  it("has its own count, which a restart of the worker does not reset", async () => {
    for (let turn = 0; turn < SETUP_OPENINGS_PER_MINUTE; turn += 1) {
      store = createSessionStore(session.area);
      expect(await store.takeSetupSlot()).toBe(true);
    }
    expect(await store.takeSetupSlot()).toBe(false);
    expect(await store.takePageJobSlot()).toBe(true);
    vi.setSystemTime(Date.now() + 60_000);
    expect(await store.takeSetupSlot()).toBe(true);
  });
});
