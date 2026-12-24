import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEmptyDatabase } from "../../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import type { ProviderType } from "@/shared/messaging/errors";
import type { AdmittedJob } from "@/shared/messaging/gate";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { manageProviders } from "./manage";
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
    await manage.recordTest("openai", "schema");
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
    });

    expect(answer).toEqual({ last4: "wxyz" });
    const read = (origin: string) =>
      vault.trial.withSecret("provider:openai", origin, (key) => Promise.resolve(key));
    expect(await read(OPENAI)).toBe(KEY);
    await expect(read("https://a.invalid")).rejects.toMatchObject({ reason: "wrong_origin" });
  });

  it("can be forgotten when Chrome closes", async () => {
    await save();
    await manage.saveKey({ id: "provider:openai", value: KEY, keyMode: "session" });

    expect(await vault.trial.describeSecret("provider:openai")).toMatchObject({
      keyMode: "session",
    });
  });

  it("works without another change of the provider", async () => {
    await save();
    await manage.recordTest("openai", "schema");

    expect(await manage.saveKey({ id: "provider:openai", value: KEY, keyMode: "stored" })).toEqual({
      last4: "wxyz",
    });
  });

  it.each([
    ["a provider that is not saved", "provider:openai", "provider_missing"],
    ["a search service, which its own task adds", "search:tavily", "not_available"],
  ] as const)("refuses one for %s", async (_name, id, reason) => {
    await expect(manage.saveKey({ id, value: KEY, keyMode: "stored" })).rejects.toMatchObject({
      error: { code: "E9", reason },
    });

    expect(await vault.describeSecret(id)).toBeNull();
    expect(await vault.trial.describeSecret(id)).toBeNull();
  });
});

describe("using a provider", () => {
  it("makes a tested one the active one", async () => {
    await save();
    await manage.recordTest("openai", "schema");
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

it("a test of a provider that was removed meanwhile is not recorded", async () => {
  await manage.recordTest("openai", "schema");

  expect(await state.readProvider("openai")).toEqual({ status: "missing" });
});
