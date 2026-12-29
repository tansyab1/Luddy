import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Workspace } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import { createWorkerEvents, type WorkerEvent } from "@/shared/messaging/worker-events";
import { createSessionStore, type SessionStore } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { draftingWorker } from "./worker";

const TAB = 7;
const SET = "3f0c2a52-7d8e-4b1a-9c3d-5e6f7a8b9c0d";
const OTHER_SET = "00000000-7d8e-4b1a-9c3d-5e6f7a8b9c0d";
const drafts = (["insight", "question", "counterpoint"] as const).map((angle) => ({
  draftId: `draft-${angle}`,
  angle,
  text: `A made-up ${angle}.`,
  editedText: null,
}));
const workspace: Workspace = {
  task: "comment",
  source: {
    origin: "pasted",
    text: "A made-up post.",
    target: null,
    comments: [],
    isShortened: false,
    hasMedia: false,
  },
  draftSet: { setId: SET, isUsed: false, drafts },
  research: null,
};

let session: SessionStore;
let published: WorkerEvent[];
const handlers = () => {
  const events = createWorkerEvents(vi.fn());
  events.subscribe("draft.used", (event) => void published.push(event));
  events.subscribe("work.changed", (event) => void published.push(event));
  return draftingWorker({ session, events } as unknown as WorkerServices);
};
const used = (setId: string, how: "insert" | "copy") =>
  handlers()["draft.used"]?.({
    from: "page",
    tabId: TAB,
    message: { v: 1, type: "draft.used", setId, how },
  });
const copiedInPanel = (setId: string, tabId = TAB) =>
  handlers()["draft.used"]?.({
    from: "panel",
    message: { v: 1, type: "draft.used", tabId, setId, how: "copy" },
  });
const stored = async () => {
  const read = await session.readWorkspace(TAB);
  return read.status === "ok" ? read.value : null;
};

beforeEach(async () => {
  published = [];
  session = createSessionStore(createFakeSessionArea().area);
  await session.saveWorkspace(TAB, workspace);
});

describe("draft.used (RS-15)", () => {
  it("counts a set once: insert and then copy is one insert", async () => {
    await used(SET, "insert");
    await used(SET, "copy");
    await copiedInPanel(SET);

    expect(published).toEqual([{ type: "draft.used", setId: SET, how: "insert" }]);
    expect((await stored())?.draftSet?.isUsed).toBe(true);
  });

  it("counts two messages at the same time once", async () => {
    await Promise.all([copiedInPanel(SET), copiedInPanel(SET)]);

    expect(published).toHaveLength(1);
  });

  it.each([
    ["another set", () => used(OTHER_SET, "copy")],
    ["a set of another tab", () => copiedInPanel(SET, 8)],
  ])("refuses %s", async (_name, send) => {
    await expect(send()).rejects.toMatchObject({
      error: { code: "E9", reason: "unknown_draft" },
    });
    expect(published).toEqual([]);
    expect((await stored())?.draftSet?.isUsed).toBe(false);
  });
});

describe("workspace messages", () => {
  const edit = { setId: SET, draftId: "draft-question", text: "My own words." };

  it("save-edit keeps the user's text beside the draft, from the panel and from the page", async () => {
    await handlers()["workspace.save-edit"]?.({
      from: "panel",
      message: { v: 1, type: "workspace.save-edit", tabId: TAB, ...edit },
    });
    await handlers()["workspace.save-edit"]?.({
      from: "page",
      tabId: TAB,
      message: { v: 1, type: "workspace.save-edit", ...edit, draftId: "draft-insight" },
    });

    expect((await stored())?.draftSet?.drafts).toEqual([
      { ...drafts[0], editedText: "My own words." },
      { ...drafts[1], editedText: "My own words." },
      drafts[2],
    ]);
  });

  it("save-edit from the page tells the panel, which could show the older text", async () => {
    const type = "workspace.save-edit";
    await handlers()[type]?.({ from: "panel", message: { v: 1, type, tabId: TAB, ...edit } });
    expect(published).toEqual([]);
    await handlers()[type]?.({ from: "page", tabId: TAB, message: { v: 1, type, ...edit } });
    expect(published).toEqual([{ type: "work.changed" }]);
  });

  it("save-edit refuses a draft that is not there", async () => {
    await expect(
      handlers()["workspace.save-edit"]?.({
        from: "panel",
        message: { v: 1, type: "workspace.save-edit", tabId: TAB, ...edit, draftId: "unknown" },
      }),
    ).rejects.toMatchObject({ error: { code: "E9", reason: "unknown_draft" } });
  });

  it("discard keeps what is not a draft: the question says that the drafts are deleted", async () => {
    const source = { ...workspace.source, origin: "selection" as const, text: "Waiting" };
    await session.putIncoming(TAB, { tab: "draft", source });

    await handlers()["workspace.discard"]?.({
      from: "panel",
      message: { v: 1, type: "workspace.discard", tabId: TAB },
    });

    expect(await stored()).toEqual({ ...workspace, draftSet: null });
    expect(await session.readIncoming(TAB)).toMatchObject({ source });
  });

  it("discard removes the work of that tab only", async () => {
    await session.saveWorkspace(8, workspace);

    await handlers()["workspace.discard"]?.({
      from: "panel",
      message: { v: 1, type: "workspace.discard", tabId: TAB },
    });

    expect(await stored()).toBeNull();
    expect(await session.readWorkspace(8)).toMatchObject({ status: "ok" });
  });
});
