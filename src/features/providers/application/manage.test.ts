import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEmptyDatabase } from "../../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import type { AppFailure, ProviderType } from "@/shared/messaging/errors";
import type { AdmittedJob } from "@/shared/messaging/gate";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { manageProviders } from "./manage";
import { removeProviders } from "./remove";
import { jobDestination } from "./stored-destination";

// As in a build without Gemini.
vi.mock("../infrastructure/registry", () => ({ PROVIDERS_IN_BUILD: ["openai", "ollama"] }));

const KEY = "made-up-words-for-a-test-wxyz";
const OPENAI = "https://api.openai.com";
const onWrite = () => Promise.resolve();
const readModelFact = () => Promise.resolve("local" as const);

let state = createStateRepository({ onWrite });
let vault = createVault({ session: createFakeSessionArea().area, onWrite });
let manage = manageProviders({ state, vault, readModelFact });

const save = (change: Partial<{ provider: ProviderType; model: string; baseUrl: string }> = {}) =>
  manage.saveProvider({ provider: "openai", model: "model-a", baseUrl: OPENAI, ...change });

/** As after a test of this model at this address, with the key that is tried now. */
const recordTest = async (
  change: Partial<{ provider: ProviderType; model: string; baseUrl: string }> = {},
) => {
  const { provider = "openai", model = "model-a", baseUrl = OPENAI } = change;
  const keyRevision = await vault.trial
    .withSecret(`provider:${provider}`, new URL(baseUrl).origin, (_key, one) =>
      Promise.resolve(one),
    )
    .catch(() => null);
  return manage.recordTest(provider, { model, baseUrl, jsonMode: "schema", keyRevision });
};

beforeEach(() => {
  useEmptyDatabase();
  state = createStateRepository({ onWrite });
  vault = createVault({ session: createFakeSessionArea().area, onWrite });
  manage = manageProviders({ state, vault, readModelFact });
});

describe("saving a provider", () => {
  it("gives the destination that a test of it is compared with, though it is not active", async () => {
    const { destination } = await save();

    expect(destination).toMatchObject({ providerLabel: "OpenAI", model: "model-a" });
    const request = { kind: "test", target: "openai" };
    const job = { from: "app", request } as unknown as AdmittedJob;
    expect(await jobDestination({ state, vault, readModelFact })(job)).toMatchObject({
      destinationId: destination?.destinationId,
    });
    expect(await state.readSettings()).toEqual({ status: "missing" });
  });

  it("gives the line of a model that Ollama calls local", async () => {
    const { destination } = await save({ provider: "ollama", baseUrl: "http://localhost:11434" });

    expect(destination).toMatchObject({ icon: "device" });
  });

  it("another model is another destination", async () => {
    const first = await save();
    const second = await save({ model: "model-b" });

    expect(second.destination?.destinationId).not.toBe(first.destination?.destinationId);
  });

  it("keeps the result of the last test only while model and address stay", async () => {
    await save();
    await recordTest();
    const tested = { jsonMode: "schema", lastTestedAt: expect.any(String) as string };
    await save();
    expect(await state.readTrial("openai")).toMatchObject({ value: tested });
    await save({ model: "model-b" });

    expect(await state.readTrial("openai")).toMatchObject({
      value: { model: "model-b", jsonMode: null, lastTestedAt: null },
    });
  });

  it.each([
    ["a provider that this build leaves out", { provider: "gemini" }, "not_available"],
    [
      "another address than the provider's own",
      { baseUrl: "https://a.invalid" },
      "address_refused",
    ],
    ["the same host without HTTPS", { baseUrl: "http://api.openai.com" }, "address_refused"],
  ] as const)("refuses %s", async (_name, change, reason) => {
    await expect(save(change)).rejects.toMatchObject({ error: { code: "E9", reason } });

    expect(await state.readTrial("openai")).toEqual({ status: "missing" });
  });
});

describe("saving a key", () => {
  it("binds it to the saved address, and gives back its last characters only", async () => {
    await save();
    const answer = await manage.saveKey({
      id: "provider:openai",
      value: KEY,
      keyMode: "stored",
      baseUrl: OPENAI,
    });

    expect(answer).toEqual({ last4: "wxyz" });
    const read = (origin: string) =>
      vault.trial.withSecret("provider:openai", origin, (key) => Promise.resolve(key));
    expect(await read(OPENAI)).toBe(KEY);
    await expect(read("https://a.invalid")).rejects.toMatchObject({ reason: "wrong_origin" });
  });

  it("can be forgotten when Chrome closes", async () => {
    await save();
    await manage.saveKey({
      id: "provider:openai",
      value: KEY,
      keyMode: "session",
      baseUrl: OPENAI,
    });

    expect(await vault.trial.describeSecret("provider:openai")).toMatchObject({
      keyMode: "session",
    });
  });

  it("works without another change of the provider", async () => {
    await save();
    await recordTest();

    expect(
      await manage.saveKey({
        id: "provider:openai",
        value: KEY,
        keyMode: "stored",
        baseUrl: OPENAI,
      }),
    ).toEqual({
      last4: "wxyz",
    });
  });

  it.each([
    ["a provider that is not saved", "provider:openai", "provider_missing"],
    ["a search service, which has its own setup", "search:tavily", "not_available"],
  ] as const)("refuses one for %s", async (_name, id, reason) => {
    await expect(
      manage.saveKey({ id, value: KEY, keyMode: "stored", baseUrl: OPENAI }),
    ).rejects.toMatchObject({
      error: { code: "E9", reason },
    });

    expect(await vault.describeSecret(id)).toBeNull();
    expect(await vault.trial.describeSecret(id)).toBeNull();
  });
});

describe("using a provider", () => {
  it("makes a tested one the active one", async () => {
    await save();
    await recordTest();
    await manage.useProvider("openai");

    expect(await state.readSettings()).toMatchObject({ value: { activeProvider: "openai" } });
  });

  it("refuses one that has not passed a test", async () => {
    await save();
    await expect(manage.useProvider("openai")).rejects.toMatchObject({
      error: { code: "E9", reason: "provider_missing" },
    });

    expect(await state.readSettings()).toEqual({ status: "missing" });
  });
});

describe("a test whose setup changed meanwhile keeps nothing", () => {
  const changed = { error: { code: "E9", reason: "trial_changed" } };

  it("the provider was removed", async () => {
    await expect(recordTest()).rejects.toMatchObject(changed);

    expect(await state.readProvider("openai")).toEqual({ status: "missing" });
  });

  it("another page entered another key", async () => {
    await save();
    await manage.saveKey({ id: "provider:openai", value: KEY, keyMode: "stored", baseUrl: OPENAI });
    const keyRevision = await vault.trial.withSecret("provider:openai", OPENAI, (_key, one) =>
      Promise.resolve(one),
    );
    await save();
    const second = { value: "made-up-untested-key", keyMode: "stored", baseUrl: OPENAI } as const;
    await manage.saveKey({ id: "provider:openai", ...second });
    const tested = { model: "model-a", baseUrl: OPENAI, jsonMode: "schema", keyRevision } as const;

    await expect(manage.recordTest("openai", tested)).rejects.toMatchObject(changed);
    expect(await vault.describeSecret("provider:openai")).toBeNull();
    expect(await state.readProvider("openai")).toEqual({ status: "missing" });
  });

  it("another page entered another model", async () => {
    await save();
    await save({ model: "model-b" });

    await expect(recordTest({ model: "model-a" })).rejects.toMatchObject(changed);
    expect(await state.readProvider("openai")).toEqual({ status: "missing" });
  });
});

describe("a key and its address belong together", () => {
  const custom = (baseUrl: string) => save({ provider: "ollama", baseUrl });
  const [A, B] = ["https://a.invalid", "https://b.invalid"];
  const key = (baseUrl: string | undefined) => ({
    id: "provider:ollama" as const,
    value: KEY,
    keyMode: "stored" as const,
    baseUrl,
  });

  it("refuses a key for an address that another page has replaced", async () => {
    await custom(A);
    await custom(B);

    await expect(manage.saveKey(key(A))).rejects.toMatchObject({
      error: { code: "E9", reason: "address_changed" },
    });
    expect(await vault.trial.describeSecret("provider:ollama")).toBeNull();
  });

  it("refuses a key without an address", async () => {
    await custom(A);

    await expect(manage.saveKey(key(undefined))).rejects.toMatchObject({
      error: { reason: "address_changed" },
    });
  });

  it("forgets the tried key when the address moves to another origin", async () => {
    await custom(`${A}/v1`);
    await manage.saveKey(key(`${A}/v1`));
    await custom(`${A}/v2`);
    expect(await vault.trial.describeSecret("provider:ollama")).toMatchObject({ status: "ok" });
    await custom(B);

    expect(await vault.trial.describeSecret("provider:ollama")).toBeNull();
  });

  it("a key for a provider that works is shown as one that is only tried", async () => {
    await custom(A);
    await recordTest({ provider: "ollama", baseUrl: A });
    await manage.saveKey(key(A));

    expect(await manage.readSettings()).toMatchObject({
      providers: [{ provider: "ollama", secret: null }],
      tried: [{ provider: "ollama", secret: { last4: "wxyz" } }],
    });
  });
});

describe("what the settings show", () => {
  const SECOND = "http://localhost:11434";
  const settings = () => manage.readSettings();
  const makeActive = async () => {
    await save();
    await manage.saveKey({ id: "provider:openai", value: KEY, keyMode: "stored", baseUrl: OPENAI });
    await recordTest();
    await manage.useProvider("openai");
  };

  it("is empty before anything was set up", async () => {
    expect(await settings()).toEqual({
      activeProvider: null,
      searchSource: "none",
      providers: [],
      tried: [],
      searchSecrets: [],
      triedSearchSecrets: [],
    });
  });

  it("names provider, model, address and at most four characters of the key", async () => {
    await makeActive();
    const shown = await settings();

    expect(shown).toMatchObject({
      activeProvider: "openai",
      providers: [
        {
          provider: "openai",
          model: "model-a",
          baseUrl: OPENAI,
          place: "cloud",
          secret: { id: "provider:openai", status: "ok", keyMode: "stored", last4: "wxyz" },
        },
      ],
      tried: [],
    });
    expect(JSON.stringify(shown)).not.toContain(KEY.slice(-5));
  });

  it("keeps what is only being tried apart from what works", async () => {
    await makeActive();
    await save({ model: "model-b" });
    await manage.saveKey({
      id: "provider:openai",
      value: "made-up-new-abcd",
      keyMode: "session",
      baseUrl: OPENAI,
    });

    expect(await settings()).toMatchObject({
      providers: [{ model: "model-a", secret: { last4: "wxyz" } }],
      tried: [{ model: "model-b", secret: { last4: "abcd", keyMode: "session" } }],
    });
  });

  it("says where each one runs, as far as anybody knows", async () => {
    await save({ provider: "ollama", baseUrl: SECOND });
    await recordTest({ provider: "ollama", baseUrl: SECOND });

    expect((await settings()).providers).toMatchObject([{ provider: "ollama", place: "device" }]);
  });

  it("leaves out a provider that this build does not have, also as the active one", async () => {
    const config = { model: "m", baseUrl: OPENAI, jsonMode: null, lastTestedAt: null };
    await state.saveProvider({ ...config, type: "gemini" });
    await state.updateSettings({ activeProvider: "gemini" });

    expect(await settings()).toMatchObject({ activeProvider: null, providers: [] });
  });

  it("names a saved search key", async () => {
    await vault.putSecret("search:tavily", {
      value: KEY,
      origin: "https://a.invalid",
      keyMode: "stored",
    });

    expect((await settings()).searchSecrets).toMatchObject([{ id: "search:tavily" }]);
  });

  it("fails if the settings cannot be read, instead of showing none", async () => {
    vi.spyOn(state, "readSettings").mockResolvedValue({ status: "unreadable" });
    manage = manageProviders({ state, vault, readModelFact });

    await expect(settings()).rejects.toMatchObject({
      error: { code: "E9", reason: "settings_unreadable" },
    });
  });
});

/** Two setup pages at the same time. Each step here waits in the middle, so the order is certain. */
describe("changes from two pages at once", () => {
  const pause = () => {
    let release = () => {};
    const until = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { until, release: () => release() };
  };
  const idle = () => new Promise((resolve) => setTimeout(resolve, 30));
  const saveKey = (from = manage) =>
    from.saveKey({ id: "provider:openai", value: KEY, keyMode: "stored", baseUrl: OPENAI });

  it("a provider that is being removed takes no new key, so none is left behind unseen", async () => {
    await save();
    const { until, release } = pause();
    const { removeProvider } = removeProviders({ state, vault, removeAccess: () => until });
    const removal = removeProvider({ provider: "openai" });
    await idle();
    const key = saveKey().then(
      () => "saved",
      (error: unknown) => (error as AppFailure).error.reason,
    );
    await idle();
    release();
    await removal;

    expect(await key).toBe("provider_missing");
    expect(await vault.trial.describeSecret("provider:openai")).toBeNull();
    expect(await state.readTrial("openai")).toEqual({ status: "missing" });
  });

  it("saving a key does not bring back an older model", async () => {
    await save();
    const { until, release } = pause();
    const slow: typeof state = {
      ...state,
      readTrial: async (type) => {
        const read = await state.readTrial(type);
        await until;
        return read;
      },
    };
    const key = saveKey(manageProviders({ state: slow, vault, readModelFact }));
    await idle();
    const newer = save({ model: "model-b" });
    await idle();
    release();
    await Promise.all([key, newer]);

    expect(await state.readTrial("openai")).toMatchObject({ value: { model: "model-b" } });
    expect(await vault.trial.describeSecret("provider:openai")).toMatchObject({ status: "ok" });
  });

  it("a provider that is being removed cannot become the active one meanwhile", async () => {
    await save();
    await recordTest();
    const { until, release } = pause();
    const { removeProvider } = removeProviders({ state, vault, removeAccess: () => until });
    const removal = removeProvider({ provider: "openai" });
    await idle();
    const use = manage.useProvider("openai").then(
      () => "used",
      (error: unknown) => (error as AppFailure).error.reason,
    );
    await idle();
    release();
    await removal;

    expect(await use).toBe("provider_missing");
    expect(await state.readSettings()).toEqual({ status: "missing" });
  });

  it("a key is not deleted in the middle of another change", async () => {
    await save();
    await saveKey();
    const { until, release } = pause();
    const slow: typeof state = {
      ...state,
      readTrial: async (type) => {
        const read = await state.readTrial(type);
        await until;
        return read;
      },
    };
    const key = saveKey(manageProviders({ state: slow, vault, readModelFact }));
    await idle();
    const { deleteKey } = removeProviders({ state, vault, removeAccess: () => until });
    const deletion = deleteKey("provider:openai");
    await idle();
    release();
    await Promise.all([key, deletion]);

    expect(await vault.trial.describeSecret("provider:openai")).toBeNull();
  });

  it("nobody waits for a program that does not answer", async () => {
    const waiting = manageProviders({ state, vault, readModelFact: () => new Promise(() => {}) });
    void waiting.saveProvider({
      provider: "ollama",
      model: "model-a",
      baseUrl: "http://localhost:11434",
    });
    await save();

    expect(await saveKey()).toEqual({ last4: "wxyz" });
  });
});
