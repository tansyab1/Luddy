import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdmittedJob } from "@/shared/messaging/gate";
import { jobDestination, storedDestination } from "./stored-destination";

const readSettings = vi.fn();
const readProvider = vi.fn();
const state = { readSettings, readProvider };
const settings = { mode: "side-panel", activeProvider: "openai", searchSource: "none" };
const config = { type: "openai", model: "model-a", baseUrl: "https://api.openai.com" };
const jobOf = (request: object) => ({ from: "app", request }) as unknown as AdmittedJob;
const draft = jobOf({ kind: "draft" });

beforeEach(() => {
  readSettings.mockReset().mockResolvedValue({ status: "ok", value: settings });
  readProvider.mockReset().mockResolvedValue({ status: "ok", value: config });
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

  it("nor with a provider that has no adapter in this build", async () => {
    const value = { ...settings, activeProvider: "anthropic" };
    readSettings.mockResolvedValue({ status: "ok", value });

    expect(await storedDestination(state)).toMatchObject({ isReady: false });
  });
});

describe("jobDestination", () => {
  it("gives the runner what the screens show", async () => {
    const line = await storedDestination(state);

    expect(await jobDestination(state)(draft)).toEqual({
      destinationId: line.isReady && line.destinationId,
      providerType: "openai",
      isLoopback: false,
    });
  });

  it("a connection test goes to the provider that is tested, active or not", async () => {
    readSettings.mockResolvedValue({ status: "missing" });
    const test = jobOf({ kind: "test", target: "openai" });

    expect(await jobDestination(state)(test)).toMatchObject({ providerType: "openai" });
  });

  it("is null for a search service, which no build can test yet, and if nothing is set up", async () => {
    expect(await jobDestination(state)(jobOf({ kind: "test", target: "tavily" }))).toBeNull();
    readProvider.mockResolvedValue({ status: "missing" });
    expect(await jobDestination(state)(draft)).toBeNull();
  });
});
