import { beforeEach, describe, expect, it, vi } from "vitest";
import { inSetupTurn } from "@/features/providers/application/in-turn";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { PostContext, Workspace } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import { eraseDatabase, type RecordKind, STORES } from "@/shared/storage/database";
import { createSessionStore } from "@/shared/storage/session-store";
import { guardedArea } from "@/shared/storage/session-area";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { allowWrites, stopWrites } from "@/shared/storage/write-stop";
import {
  breakDatabase,
  rawRecords,
  storeNamesInDatabase,
  useEmptyDatabase,
} from "../../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import { createDeleteEverything } from "./delete-everything";

const AT = "2026-12-23T10:00:00.000Z";
const ORIGIN = "https://api.openai.com";
const TAB = 7;
const consent = { version: DISCLOSURE_VERSION, agreedAt: AT };
const provider = {
  type: "openai",
  model: "model-a",
  baseUrl: ORIGIN,
  jsonMode: "schema",
  lastTestedAt: AT,
} as const;
const usage = {
  date: "2026-12-23",
  event: "suggestions_shown",
  providerType: "openai",
  outcome: "completed",
} as const;
const source: PostContext = {
  origin: "pasted",
  text: "Marker post.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
};
const workspace: Workspace = {
  task: "comment",
  source,
  draftSet: {
    setId: "set-1",
    isUsed: false,
    drafts: (["insight", "question", "counterpoint"] as const).map((angle) => ({
      ...{ draftId: angle, angle, text: "Marker draft.", editedText: null },
    })),
  },
  research: null,
};
const secret = { value: "made-up-words-for-a-test", origin: ORIGIN };
const voice = { tone: null, expertise: "Marker", language: null, avoidPhrases: [], samples: [] };

const steps: string[] = [];
const onWrite = vi.fn(() => Promise.resolve());
const tell = vi.fn(() => Promise.resolve());
const removeTrigger = vi.fn<() => Promise<void>>();
const giveUpAccess = vi.fn<() => Promise<void>>();
let area = createFakeSessionArea();
let parts: ReturnType<typeof create>;

function create() {
  const guarded = guardedArea(area.area);
  const state = createStateRepository({ onWrite });
  const vault = createVault({ session: guarded, onWrite });
  const session = createSessionStore(guarded);
  const deleteEverything = createDeleteEverything({
    ...{ state, session: guarded, tell, removeTrigger, giveUpAccess, eraseDatabase },
    writes: { stop: stopWrites, allow: allowWrites },
  });
  return { state, vault, session, deleteEverything };
}

/** One of each kind. A new kind of record does not compile here until it has an entry. */
const FILL: Readonly<Record<RecordKind, () => Promise<unknown>>> = {
  settings: () => parts.state.updateSettings({ mode: "side-panel", activeProvider: "openai" }),
  provider: () => parts.state.saveProvider(provider),
  "provider-trial": () => parts.state.saveTrial(provider),
  consent: () => parts.state.saveConsent(consent),
  activation: () => parts.state.recordInstall(AT),
  usage: () => parts.state.addUsage(usage),
  "vault-key": () => parts.vault.putVoice(voice),
  voice: () => parts.vault.putVoice(voice),
  secret: () => parts.vault.putSecret("provider:openai", { ...secret, keyMode: "stored" }),
  "secret-trial": () =>
    parts.vault.trial.putSecret("search:tavily", { ...secret, keyMode: "session" }),
};
async function fill() {
  for (const write of Object.values(FILL)) await write();
  await parts.session.saveWorkspace(TAB, workspace);
  await parts.session.putIncoming(TAB, { tab: "draft", source });
  await parts.session.putPageState(TAB, "supported");
  await parts.session.takePageJobSlot();
  await parts.session.takeSetupSlot();
}
const kindsIn = async (name: keyof typeof STORES) =>
  new Set(Object.keys(await rawRecords(name)).map((key) => key.split(":")[0]));
const expectNothing = async () => {
  expect(await rawRecords("state")).toEqual({});
  expect(await rawRecords("vault")).toEqual({});
  expect(area.contents()).toEqual({});
};

beforeEach(async () => {
  useEmptyDatabase();
  steps.length = 0;
  onWrite.mockClear();
  tell.mockReset().mockImplementation(() => Promise.resolve(void steps.push("tell")));
  removeTrigger.mockReset().mockImplementation(async () => {
    steps.push(`trigger, consent ${await parts.state.consentStatus()}`);
  });
  giveUpAccess.mockReset().mockImplementation(async () => {
    steps.push(`access, ${(await storeNamesInDatabase()).length} stores`);
  });
  area = createFakeSessionArea();
  parts = create();
  await fill();
});

describe("Delete everything (AC-025b)", () => {
  it("empties every store of the list and the whole session area", async () => {
    for (const name of ["state", "vault"] as const) {
      expect(await kindsIn(name)).toEqual(new Set(STORES[name]));
    }
    expect(Object.keys(area.contents()).length).toBeGreaterThan(5);

    await parts.deleteEverything();

    await expectNothing();
  });

  it("goes in the order of architecture §6: consent, trigger, data, access", async () => {
    await parts.deleteEverything();
    expect(steps).toEqual(["trigger, consent missing", "tell", "access, 0 stores"]);
  });

  it("also takes what an unknown part has left in the session area", async () => {
    await area.area.set({ "from-a-later-version": 1 });
    await parts.deleteEverything();
    expect(area.contents()).toEqual({});
  });

  it("works a second time, and for a new installation", async () => {
    await parts.deleteEverything();
    await parts.deleteEverything();
    await expectNothing();
  });

  it("two pages can ask at once", async () => {
    await Promise.all([parts.deleteEverything(), parts.deleteEverything()]);
    expect(giveUpAccess).toHaveBeenCalledOnce();
    await expectNothing();
  });
});

describe("nothing is written afterwards (NR-118)", () => {
  const edit = { setId: "set-1", draftId: "insight", text: "Marker edit." };
  const LATE: readonly (readonly [string, () => Promise<unknown>])[] = [
    ["an edit of a draft", () => parts.session.saveEdit(TAB, edit)],
    ["a new set of drafts", () => parts.session.saveWorkspace(TAB, workspace)],
    ["text for the panel", () => parts.session.putIncoming(TAB, { tab: "draft", source })],
    ["the state of a page", () => parts.session.putPageState(8, "supported")],
    ["a count of page jobs", () => parts.session.takePageJobSlot()],
    ["a count of opened setups", () => parts.session.takeSetupSlot()],
    [
      "a note in the diagnostics",
      () =>
        parts.session.addDiagnostic({
          ...{ event: "job_finished", requestId: null, providerType: null },
          ...{ code: null, status: null, durationMs: 1 },
        }),
    ],
    ...Object.entries(FILL),
    [
      "a change of the setup with several steps",
      () =>
        inSetupTurn(async () => {
          await parts.vault.trial.putSecret("provider:openai", { ...secret, keyMode: "session" });
          await parts.state.saveTrial(provider);
          await parts.vault.trial.putSecret("provider:openai", { ...secret, keyMode: "stored" });
        }),
    ],
  ];

  it.each(LATE)("%s, begun right before", async (_name, write) => {
    const late = write().catch(() => undefined);
    await Promise.all([parts.deleteEverything(), late]);
    await expectNothing();
  });

  it.each(LATE)("%s, begun while it runs", async (_name, write) => {
    let late: Promise<unknown> = Promise.resolve();
    removeTrigger.mockImplementation(() => {
      late = write().catch(() => undefined);
      return Promise.resolve();
    });
    await parts.deleteEverything();
    await late;
    await expectNothing();
  });

  it.each(LATE)("%s, begun after it", async (_name, write) => {
    await parts.deleteEverything();
    // It fails, or it finds nothing that it could change.
    expect(await write().catch(() => "refused")).toBeOneOf(["refused", false]);
    await expectNothing();
  });

  it("until the user agrees again", async () => {
    await parts.deleteEverything();
    allowWrites();
    await fill();
    expect(await parts.state.consentStatus()).toBe("given");
    expect(await parts.session.readWorkspace(TAB)).toMatchObject({ status: "ok" });
  });
});

describe("a failure half-way", () => {
  const FAILURE = new AppFailure({ code: "E9", reason: "access_kept" });

  it.each([
    ["the trigger", () => removeTrigger.mockRejectedValueOnce(FAILURE)],
    ["the access", () => giveUpAccess.mockRejectedValueOnce(FAILURE)],
  ])("at %s is reported, and the next try finishes", async (_name, fail) => {
    fail();
    await expect(parts.deleteEverything()).rejects.toBe(FAILURE);
    expect(await parts.state.consentStatus()).toBe("missing");
    await parts.deleteEverything();
    await expectNothing();
    expect(giveUpAccess).toHaveBeenCalled();
  });

  it("at the session area: Luddy is off, the rest is there, and single items can be deleted", async () => {
    const { get } = area.area;
    vi.spyOn(area.area, "remove").mockRejectedValueOnce(new Error("made up"));
    await expect(parts.deleteEverything()).rejects.toThrow("SessionStorage");
    expect(giveUpAccess).not.toHaveBeenCalled();
    expect(await parts.state.consentStatus()).toBe("missing");
    await parts.vault.deleteVoice();
    expect(await parts.vault.getVoice()).toEqual({ status: "missing" });
    expect(await get(null)).not.toEqual({});
    await parts.deleteEverything();
    await expectNothing();
  });

  it("at the database: reported from the first step on, and repeatable", async () => {
    const { indexedDB: working } = globalThis;
    breakDatabase();
    await expect(parts.deleteEverything()).rejects.toThrow("UnknownError");
    vi.stubGlobal("indexedDB", working);
    vi.spyOn(working, "deleteDatabase").mockImplementationOnce(() => {
      throw new DOMException("made up", "UnknownError");
    });
    await expect(parts.deleteEverything()).rejects.toThrow("UnknownError");
    expect(await parts.state.readActivation()).toMatchObject({ status: "ok" });
    await parts.deleteEverything();
    await expectNothing();
  });
});
