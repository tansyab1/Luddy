import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdmittedJob } from "@/shared/messaging/gate";
import type { ReadModelFact } from "../infrastructure/ollama-model-facts";
import { jobDestination, storedDestination } from "./stored-destination";

// As if every adapter were written, but for one.
vi.mock("../infrastructure/registry", () => ({ PROVIDERS_IN_BUILD: ["openai", "ollama"] }));

const readSettings = vi.fn();
const readProvider = vi.fn();
const readTrial = vi.fn();
const describeSecret = vi.fn();
const describeTrial = vi.fn();
const state = { readSettings, readProvider, readTrial };
const readModelFact = vi.fn<ReadModelFact>();
const services = {
  state,
  readModelFact,
  vault: { describeSecret, trial: { describeSecret: describeTrial } },
};
const savedKey = { id: "provider:openai", status: "ok", keyMode: "stored", last4: "wxyz" };
const settings = { mode: "side-panel", activeProvider: "openai", searchSource: "none" };
const config = {
  type: "openai",
  model: "model-a",
  baseUrl: "https://api.openai.com",
  jsonMode: "object",
};
const jobOf = (request: object) => ({ from: "app", request }) as unknown as AdmittedJob;
const draft = jobOf({ kind: "draft" });

beforeEach(() => {
  readSettings.mockReset().mockResolvedValue({ status: "ok", value: settings });
  readProvider.mockReset().mockResolvedValue({ status: "ok", value: config });
  readTrial.mockReset().mockResolvedValue({ status: "missing" });
  describeSecret.mockReset().mockResolvedValue(savedKey);
  describeTrial.mockReset().mockResolvedValue(null);
  readModelFact.mockReset().mockResolvedValue("unknown");
});

describe("storedDestination", () => {
  it("describes the active provider", async () => {
    const line = await storedDestination({ state, readModelFact });

    expect(line).toMatchObject({ key: "DL3", isReady: true, model: "model-a" });
    expect(readProvider).toHaveBeenCalledExactlyOnceWith("openai");
  });

  it.each([
    ["nothing was saved", { status: "missing" }],
    ["the settings are damaged", { status: "unreadable" }],
    ["no provider is active", { status: "ok", value: { ...settings, activeProvider: null } }],
  ])("nothing can be sent if %s", async (_name, stored) => {
    readSettings.mockResolvedValue(stored);

    expect(await storedDestination({ state, readModelFact })).toMatchObject({ isReady: false });
    expect(readProvider).not.toHaveBeenCalled();
  });

  it.each(["missing", "unreadable"])("nor if the provider's settings are %s", async (status) => {
    readProvider.mockResolvedValue({ status });

    expect(await storedDestination({ state, readModelFact })).toMatchObject({ isReady: false });
  });

  it.each([
    ["is local", "local", "DL4", "device"],
    ["is a cloud model", "cloud", "DL9", "cloud"],
    ["is not known", "unknown", "DL12", "cloud"],
  ] as const)("a model of Ollama that %s", async (_name, fact, key, icon) => {
    const value = { type: "ollama", model: "model-a:8b", baseUrl: "http://localhost:11434" };
    readProvider.mockResolvedValue({ status: "ok", value });
    readModelFact.mockResolvedValue(fact);
    const line = await storedDestination({ state, readModelFact }, "ollama");

    expect(line).toMatchObject({ key, isReady: true, draft: { icons: [icon] } });
    expect(readModelFact).toHaveBeenCalledExactlyOnceWith({
      model: "model-a:8b",
      baseUrl: "http://localhost:11434",
    });
  });

  it.each([
    ["the provider's own search", "native", "DL1", "OpenAI"],
    ["a search service of this build", "tavily", "DL2", "Tavily"],
    ["no search", "none", "DL3", null],
  ])("says that research uses %s", async (_name, searchSource, key, label) => {
    readSettings.mockResolvedValue({ status: "ok", value: { ...settings, searchSource } });

    expect(await storedDestination({ state, readModelFact })).toMatchObject({
      key,
      search: { source: searchSource, label },
    });
  });

  it.each([
    ["openai", "native", "native"],
    ["openai", "tavily", "tavily"],
    ["ollama", "native", "none"],
  ])(
    "tells a job of %s with the choice %s to search with %s",
    async (type, choice, searchSource) => {
      const value = { ...settings, activeProvider: type, searchSource: choice };
      readSettings.mockResolvedValue({ status: "ok", value });
      const baseUrl = type === "ollama" ? "http://localhost:11434" : config.baseUrl;
      readProvider.mockResolvedValue({ status: "ok", value: { ...config, type, baseUrl } });

      expect(await jobDestination(services)(draft)).toMatchObject({ searchSource });
    },
  );

  it("asks nobody about the models of other providers", async () => {
    await storedDestination({ state, readModelFact });

    expect(readModelFact).not.toHaveBeenCalled();
  });

  it("describes another provider than the active one if asked", async () => {
    readSettings.mockResolvedValue({ status: "missing" });

    expect(await storedDestination({ state, readModelFact }, "openai")).toMatchObject({
      isReady: true,
    });
  });

  it("nor with a provider that has no adapter in this build", async () => {
    const value = { ...settings, activeProvider: "anthropic" };
    readSettings.mockResolvedValue({ status: "ok", value });

    expect(await storedDestination({ state, readModelFact })).toMatchObject({ isReady: false });
  });
});

describe("jobDestination", () => {
  it("gives the runner what the screens show", async () => {
    const line = await storedDestination({ state, readModelFact });

    expect(await jobDestination(services)(draft)).toEqual({
      destinationId: line.isReady && line.destinationId,
      providerType: "openai",
      model: "model-a",
      baseUrl: "https://api.openai.com",
      isLoopback: false,
      hasKey: true,
      modelFact: "unknown",
      jsonMode: "object",
      searchSource: "none",
    });
    expect(describeSecret).toHaveBeenCalledExactlyOnceWith("provider:openai");
  });

  it.each([
    ["is missing", null],
    ["was forgotten", { ...savedKey, keyMode: "session", status: "gone" }],
    ["is damaged", { ...savedKey, status: "damaged" }],
  ])("says that there is no key if it %s", async (_name, info) => {
    describeSecret.mockResolvedValue(info);

    expect(await jobDestination(services)(draft)).toMatchObject({ hasKey: false });
  });

  it("asks Ollama again each time, so a model that moved is another destination", async () => {
    const value = { ...config, type: "ollama", baseUrl: "http://localhost:11434" };
    readProvider.mockResolvedValue({ status: "ok", value });
    readSettings.mockResolvedValue({
      status: "ok",
      value: { ...settings, activeProvider: "ollama" },
    });
    readModelFact.mockResolvedValueOnce("local").mockResolvedValueOnce("cloud");
    const before = await jobDestination(services)(draft);
    const after = await jobDestination(services)(draft);

    expect(before).toMatchObject({ modelFact: "local", isLoopback: true });
    expect(after).toMatchObject({ modelFact: "cloud" });
    expect(after?.destinationId).not.toBe(before?.destinationId);
  });

  it("a connection test goes to the provider that is tested, active or not", async () => {
    readSettings.mockResolvedValue({ status: "missing" });
    const test = jobOf({ kind: "test", target: "openai" });

    expect(await jobDestination(services)(test)).toMatchObject({ providerType: "openai" });
  });

  describe("while a changed provider is only being tried", () => {
    const test = jobOf({ kind: "test", target: "openai" });
    beforeEach(() => {
      readTrial.mockResolvedValue({ status: "ok", value: { ...config, model: "model-b" } });
      describeTrial.mockResolvedValue(savedKey);
      describeSecret.mockResolvedValue(null);
    });

    it("a test uses what is tried, with its key", async () => {
      expect(await jobDestination(services)(test)).toMatchObject({
        model: "model-b",
        hasKey: true,
      });
    });

    it("a draft does not", async () => {
      expect(await jobDestination(services)(draft)).toMatchObject({
        model: "model-a",
        hasKey: false,
      });
    });

    it.each([null, { ...savedKey, status: "gone" }, { ...savedKey, status: "damaged" }])(
      "a test uses the saved key if there is no new one that can be used",
      async (info) => {
        describeTrial.mockResolvedValue(info);
        describeSecret.mockResolvedValue(savedKey);

        expect(await jobDestination(services)(test)).toMatchObject({ hasKey: true });
      },
    );
  });

  it("a search service has a fixed place, and a key that is saved or tried", async () => {
    const test = jobOf({ kind: "test", target: "tavily" });
    describeSecret.mockResolvedValue(null);
    expect(await jobDestination(services)(test)).toMatchObject({
      destinationId: "search-tavily",
      providerType: null,
      baseUrl: "https://api.tavily.com",
      isLoopback: false,
      hasKey: false,
    });
    describeTrial.mockResolvedValue({ ...savedKey, id: "search:tavily" });
    expect(await jobDestination(services)(test)).toMatchObject({ hasKey: true });
  });

  it("is null if nothing is set up", async () => {
    readProvider.mockResolvedValue({ status: "missing" });
    expect(await jobDestination(services)(draft)).toBeNull();
  });
});
