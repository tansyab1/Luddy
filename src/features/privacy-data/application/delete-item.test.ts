import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { VoiceProfile } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import {
  breakDatabase,
  putRaw,
  rawRecords,
  useEmptyDatabase,
} from "../../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import { createDeleteItem, type Item } from "./delete-item";
import { createListData } from "./list-data";

const AT = "2026-12-23T10:00:00.000Z";
const ORIGIN = "https://api.openai.com";
const KEY = "made-up-words-for-a-test-4F2A";
const TRIED_KEY = "made-up-words-for-a-test-9C1D";
const VOICE: VoiceProfile = {
  ...{ tone: "warm", expertise: "Marker", language: null, avoidPhrases: [], samples: [] },
};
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

const onWrite = vi.fn(() => Promise.resolve());
let state: ReturnType<typeof createStateRepository>;
let vault: ReturnType<typeof createVault>;
let session = createFakeSessionArea();
const keys = async () =>
  [...Object.keys(await rawRecords("state")), ...Object.keys(await rawRecords("vault"))].toSorted();
const list = () => createListData({ state, vault, settleFlag: () => Promise.resolve() })();
const remove = (item: Item) => createDeleteItem({ state, vault })(item);

beforeEach(async () => {
  useEmptyDatabase();
  session = createFakeSessionArea();
  state = createStateRepository({ onWrite });
  vault = createVault({ session: session.area, onWrite });
  await state.recordInstall(AT);
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: AT });
  await state.saveProvider(provider);
  await state.saveTrial({ ...provider, model: "model-b" });
  await state.updateSettings({
    ...{ mode: "side-panel", activeProvider: "openai", searchSource: "native" },
    searchNoticeAcceptedFor: "openai",
  });
  await state.updateActivation({ activatedWithin24h: "yes" });
  await state.addUsage(usage);
  await vault.putSecret("provider:openai", { value: KEY, origin: ORIGIN, keyMode: "stored" });
  await vault.trial.putSecret("provider:openai", {
    value: TRIED_KEY,
    origin: ORIGIN,
    keyMode: "session",
  });
  await vault.putVoice(VOICE);
});

describe("what is listed", () => {
  it("everything that is stored, without a key, a voice or a text", async () => {
    const data = await list();
    expect(data).toEqual({
      secrets: [{ id: "provider:openai", status: "ok", keyMode: "stored", last4: "4F2A" }],
      // Stored too, although Luddy does not use them (review L1).
      triedSecrets: [{ id: "provider:openai", status: "ok", keyMode: "session", last4: "9C1D" }],
      settings: {
        ...{ mode: "side-panel", activeProvider: "openai", searchSource: "native" },
        providers: [{ provider: "openai", model: "model-a", baseUrl: ORIGIN }],
        triedProviders: [{ provider: "openai", model: "model-b", baseUrl: ORIGIN }],
      },
      ...{ searchNoticeAcceptedFor: "openai", voice: "ok" },
      consent: { version: DISCLOSURE_VERSION, agreedAt: AT },
      ...{
        installedAt: AT,
        activatedWithin24h: "yes",
        isFlagDeleted: false,
        usage: [{ ...usage, count: 1 }],
        damaged: [],
      },
    });
    expect(JSON.stringify(data)).not.toMatch(/marker|made-up/i);
  });

  it("nothing, for a new database", async () => {
    useEmptyDatabase();
    expect(await list()).toEqual({
      ...{ secrets: [], triedSecrets: [], settings: null },
      ...{ searchNoticeAcceptedFor: null, voice: "none" },
      ...{
        consent: null,
        installedAt: null,
        activatedWithin24h: "unset",
        isFlagDeleted: false,
        usage: [],
        damaged: [],
      },
    });
  });

  it("a key and an address that are only being tried", async () => {
    await vault.deleteSecret("provider:openai");
    await vault.trial.putSecret("provider:openai", {
      value: TRIED_KEY,
      origin: ORIGIN,
      keyMode: "stored",
    });
    await state.deleteProvider("openai");
    await state.saveTrial({ ...provider, model: "model-b" });
    expect(await list()).toMatchObject({
      ...{ secrets: [], triedSecrets: [{ id: "provider:openai", last4: "9C1D" }] },
      settings: { providers: [], triedProviders: [{ model: "model-b" }] },
    });
  });

  it("damaged records are named, so that they can be deleted (AC-025d)", async () => {
    const usageKey = (await keys()).find((key) => key.startsWith("usage")) ?? "";
    for (const key of ["settings", "consent", "activation", usageKey]) {
      await putRaw("state", key, "damaged");
    }
    await putRaw("vault", "voice", "damaged");
    await putRaw("vault", "secret:provider:openai", "damaged");
    expect(await list()).toMatchObject({
      damaged: ["settings", "consent", "activation", "usage"],
      voice: "damaged",
      secrets: [{ id: "provider:openai", status: "damaged" }],
      ...{ consent: null, installedAt: null, usage: [] },
    });
  });

  it("a damaged provider counts as damaged settings", async () => {
    await putRaw("state", "provider:openai", "damaged");
    expect(await list()).toMatchObject({ damaged: ["settings"] });
  });

  it("fails if the store does not answer, and does not say that nothing is stored", async () => {
    breakDatabase();
    await expect(list()).rejects.toThrow("UnknownError");
  });

  it("works out an open flag first, and lists the rest if that fails", async () => {
    const settleFlag = vi.fn(() => state.updateActivation({ activatedWithin24h: "no" }));
    expect(await createListData({ state, vault, settleFlag })()).toMatchObject({
      activatedWithin24h: "no",
    });
    settleFlag.mockRejectedValue(new Error("made up"));
    expect(await createListData({ state, vault, settleFlag })()).toMatchObject({ voice: "ok" });
  });
});

describe("each item deletes what architecture §6 says", () => {
  const goneBy = async (item: Item) => {
    const before = await keys();
    await remove(item);
    const after = await keys();
    return before.filter((key) => !after.includes(key));
  };

  it("settings: the configuration of every provider, and keys that were only tried", async () => {
    expect(await goneBy("settings")).toEqual([
      ...["provider-trial:openai", "provider:openai", "secret-trial:provider:openai", "settings"],
    ]);
    expect(Object.keys(session.contents())).toEqual([]);
    expect(await vault.describeSecret("provider:openai")).toMatchObject({ status: "ok" });
  });

  it("consent: also the accepted search notice, and the other settings stay", async () => {
    expect(await goneBy("consent")).toEqual(["consent"]);
    expect(await state.readSettings()).toMatchObject({
      value: { mode: "side-panel", activeProvider: "openai", searchNoticeAcceptedFor: null },
    });
  });

  it("usage counts", async () => {
    expect(await goneBy("usage")).toEqual(["usage:2026-12-23:suggestions_shown:openai:completed"]);
  });

  it("the flag, and it stays unset", async () => {
    expect(await goneBy("activation")).toEqual([]);
    expect(await state.readActivation()).toEqual({
      status: "ok",
      value: { installedAt: AT, activatedWithin24h: "unset", isFlagDeleted: true },
    });
  });

  it("the install time, and the flag stays", async () => {
    expect(await goneBy("install-time")).toEqual([]);
    expect(await state.readActivation()).toMatchObject({
      value: { installedAt: null, activatedWithin24h: "yes" },
    });
  });

  it.each(["settings", "consent", "usage", "activation", "install-time"] as const)(
    "%s: also if the record is damaged",
    async (item) => {
      for (const key of Object.keys(await rawRecords("state")))
        await putRaw("state", key, "damaged");
      await remove(item);
      const { damaged } = await list();
      expect(damaged).not.toContain(item === "install-time" ? "activation" : item);
    },
  );

  it("a store that refuses is a failure, and nothing has changed (AC-025c)", async () => {
    const { indexedDB: working } = globalThis;
    breakDatabase();
    for (const item of ["settings", "consent", "usage", "activation", "install-time"] as const) {
      await expect(remove(item)).rejects.toThrow("UnknownError");
    }
    vi.stubGlobal("indexedDB", working);
    expect(await list()).toMatchObject({ activatedWithin24h: "yes", usage: [{ count: 1 }] });
  });
});
