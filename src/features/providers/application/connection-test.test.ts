import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobDestination, JobContext } from "@/shared/messaging/jobs";
import { AppFailure } from "@/shared/messaging/errors";
import type { CallContext, ModelProvider } from "../domain/provider";
import { createConnectionTest } from "./connection-test";

const test = vi.fn<(context: CallContext) => Promise<object>>();
const recordTest = vi.fn<(provider: string, tested: object) => Promise<void>>();
const lend = vi.fn();
const tested = {
  model: "model-a",
  baseUrl: "https://api.openai.com",
  jsonMode: "schema",
  keyRevision: "revision-1",
};
const adapter: ModelProvider = {
  capabilities: { nativeSearch: true, jsonMode: "schema" },
  generate: vi.fn(),
  test,
};
const confirmed: JobDestination = {
  destinationId: "shown",
  providerType: "openai",
  model: "model-a",
  baseUrl: "https://api.openai.com",
  isLoopback: false,
  hasKey: true,
  modelFact: "unknown",
  jsonMode: "schema",
  searchSource: "none",
};
let changes: Partial<ModelProvider> = {};
const { signal } = new AbortController();
const report = vi.fn();
const send = vi.fn();
const store = vi.fn();
const context = { signal, report, send, store } as unknown as JobContext;

const refused = (reason: string) => new AppFailure({ code: "E9", reason });

const run = (target: "openai" | "anthropic" | "tavily" = "openai") =>
  createConnectionTest({
    providers: new Map([["openai", { ...adapter, ...changes }]]),
    keyForTest: lend,
    recordTest,
  })(
    {
      from: "app",
      tabId: null,
      request: { v: 1, requestId: "request-1", destinationId: "shown", kind: "test", target },
    },
    context,
  );

beforeEach(() => {
  vi.resetAllMocks();
  changes = {};
  test.mockResolvedValue({});
  lend.mockReturnValue({ withKey: "the key lender", revision: () => "revision-1" });
  send.mockImplementation((request: (signal: AbortSignal, to: JobDestination) => unknown) =>
    request(signal, confirmed),
  );
  store.mockImplementation((write: () => unknown) => write());
});

describe("the connection test", () => {
  it("tests what the runner has confirmed, and records it", async () => {
    expect(await run()).toEqual({ kind: "test", target: "openai" });

    expect(test).toHaveBeenCalledExactlyOnceWith({
      model: "model-a",
      baseUrl: "https://api.openai.com",
      signal,
      withKey: "the key lender",
      modelFact: "unknown",
      jsonMode: "schema",
    });
    expect(lend).toHaveBeenCalledExactlyOnceWith("openai");
    expect(report).toHaveBeenCalledExactlyOnceWith({ type: "progress", step: "testing" });
    expect(recordTest).toHaveBeenCalledExactlyOnceWith("openai", tested);
  });

  it("passes on the models that the test found", async () => {
    const models = [{ name: "model-a", runs: "local" }];
    test.mockResolvedValue({ models });

    expect(await run()).toEqual({ kind: "test", target: "openai", models });
  });

  it("sends and stores only through the runner", async () => {
    send.mockRejectedValue(new AppFailure({ code: "policy", reason: "consent_missing" }));

    await expect(run()).rejects.toBeInstanceOf(AppFailure);
    expect(test).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });

  describe("with several ways to ask for JSON", () => {
    const modes = () => test.mock.calls.map(([{ jsonMode }]) => jsonMode);
    beforeEach(() => {
      changes = { jsonModesToTry: ["schema", "object", "prompt"] };
    });

    it.each(["unexpected_status", "not_json", "wrong_shape", "empty_answer"])(
      "goes on after %s, and records the first way that works",
      async (reason) => {
        test.mockRejectedValueOnce(refused(reason));

        await run();
        expect(modes()).toEqual(["schema", "object"]);
        // Consent and destination are checked again before each request.
        expect(send).toHaveBeenCalledTimes(2);
        expect(recordTest).toHaveBeenCalledExactlyOnceWith("openai", {
          ...tested,
          jsonMode: "object",
        });
      },
    );

    it("fails after the last one", async () => {
      test.mockRejectedValue(refused("not_json"));

      await expect(run()).rejects.toMatchObject({ error: { reason: "not_json" } });
      expect(modes()).toEqual(["schema", "object", "prompt"]);
      expect(recordTest).not.toHaveBeenCalled();
    });

    it.each([
      new AppFailure({ code: "E1", reason: "invalid_key" }),
      new AppFailure({ code: "E6", reason: "server_error" }),
      new AppFailure({ code: "policy", reason: "consent_missing" }),
      refused("is_ollama"),
      refused("cut_off"),
      new Error("made up"),
    ])("does not go on after %s", async (error) => {
      test.mockRejectedValue(error);

      await expect(run()).rejects.toBe(error);
      expect(modes()).toEqual(["schema"]);
    });
  });

  it("that fails is not recorded", async () => {
    test.mockRejectedValue(new AppFailure({ code: "E1", reason: "invalid_key" }));

    await expect(run()).rejects.toMatchObject({ error: { code: "E1" } });
    expect(recordTest).not.toHaveBeenCalled();
  });

  it.each(["anthropic", "tavily"] as const)("has no adapter for %s", async (target) => {
    await expect(run(target)).rejects.toMatchObject({
      error: { code: "E9", reason: "not_available" },
    });
    expect(send).not.toHaveBeenCalled();
  });
});
