import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdmittedJob } from "@/shared/messaging/gate";
import { jobDestination, storedDestination } from "./stored-destination";

// As if every adapter were written, but for one.
vi.mock("../infrastructure/registry", () => ({ PROVIDERS_IN_BUILD: ["openai", "ollama"] }));

const readSettings = vi.fn();
const readProvider = vi.fn();
const describeSecret = vi.fn();
const state = { readSettings, readProvider };
const services = { state, vault: { describeSecret } };
const savedKey = { id: "provider:openai", status: "ok", keyMode: "stored", last4: "wxyz" };
const settings = { mode: "side-panel", activeProvider: "openai", searchSource: "none" };
const config = { type: "openai", model: "model-a", baseUrl: "https://api.openai.com" };
const jobOf = (request: object) => ({ from: "app", request }) as unknown as AdmittedJob;
const draft = jobOf({ kind: "draft" });

beforeEach(() => {
  readSettings.mockReset().mockResolvedValue({ status: "ok", value: settings });
  readProvider.mockReset().mockResolvedValue({ status: "ok", value: config });
  describeSecret.mockReset().mockResolvedValue(savedKey);
});

describe("storedDestination", () => {
  it("describes the active provider", async () => {
    const line = await storedDestination(state);

    expect(line).toMatchObject({ key: "DL3", isReady: true, model: "model-a" });
    expect(readProvider).toHaveBeenCalledExactlyOnceWith("openai");
  });

  it.each([
    ["nothing was saved", { status: "missing" }],
    ["the settings are damaged", { status: "unreadable" }],
    ["no provider is active", { status: "ok", value: { ...settings, activeProvider: null } }],
  ])("nothing can be sent if %s", async (_name, stored) => {
    readSettings.mockResolvedValue(stored);

    expect(await storedDestination(state)).toMatchObject({ isReady: false });
    expect(readProvider).not.toHaveBeenCalled();
  });

  it.each(["missing", "unreadable"])("nor if the provider's settings are %s", async (status) => {
    readProvider.mockResolvedValue({ status });

    expect(await storedDestination(state)).toMatchObject({ isReady: false });
  });

  it.each([
    ["a cloud tag", "model-a:120b-cloud", "DL9"],
    ["no cloud tag, which proves nothing", "model-a:8b", "DL12"],
  ])("a model of Ollama with %s", async (_name, model, key) => {
    const value = { type: "ollama", model, baseUrl: "http://localhost:11434" };
    readProvider.mockResolvedValue({ status: "ok", value });
    const line = await storedDestination(state, "ollama");

    expect(line).toMatchObject({ key, isReady: true });
    expect(line.draft.icons).not.toContain("device");
  });

  it("describes another provider than the active one if asked", async () => {
    readSettings.mockResolvedValue({ status: "missing" });

    expect(await storedDestination(state, "openai")).toMatchObject({ isReady: true });
  });

  it("nor with a provider that has no adapter in this build", async () => {
    const value = { ...settings, activeProvider: "anthropic" };
    readSettings.mockResolvedValue({ status: "ok", value });

    expect(await storedDestination(state)).toMatchObject({ isReady: false });
  });
});

describe("jobDestination", () => {
  it("gives the runner what the screens show", async () => {
    const line = await storedDestination(state);

    expect(await jobDestination(services)(draft)).toEqual({
      destinationId: line.isReady && line.destinationId,
      providerType: "openai",
      model: "model-a",
      baseUrl: "https://api.openai.com",
      isLoopback: false,
      hasKey: true,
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

  it("a connection test goes to the provider that is tested, active or not", async () => {
    readSettings.mockResolvedValue({ status: "missing" });
    const test = jobOf({ kind: "test", target: "openai" });

    expect(await jobDestination(services)(test)).toMatchObject({ providerType: "openai" });
  });

  it("is null for a search service, which no build can test yet, and if nothing is set up", async () => {
    expect(await jobDestination(services)(jobOf({ kind: "test", target: "tavily" }))).toBeNull();
    readProvider.mockResolvedValue({ status: "missing" });
    expect(await jobDestination(services)(draft)).toBeNull();
  });
});
