import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobDestination, JobContext } from "@/shared/messaging/jobs";
import { AppFailure } from "@/shared/messaging/errors";
import type { CallContext, ModelProvider } from "../domain/provider";
import { createConnectionTest } from "./connection-test";

const test = vi.fn<(context: CallContext) => Promise<object>>();
const recordTest = vi.fn<(provider: string, jsonMode: string | null) => Promise<void>>();
const lend = vi.fn();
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
};
const { signal } = new AbortController();
const report = vi.fn();
const send = vi.fn();
const store = vi.fn();
const context = { signal, report, send, store } as unknown as JobContext;

const run = (target: "openai" | "anthropic" | "tavily" = "openai") =>
  createConnectionTest({
    providers: new Map([["openai", adapter]]),
    withKeyOf: lend,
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
  test.mockResolvedValue({});
  lend.mockReturnValue("the key lender");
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
    });
    expect(lend).toHaveBeenCalledExactlyOnceWith("openai");
    expect(report).toHaveBeenCalledExactlyOnceWith({ type: "progress", step: "testing" });
    expect(recordTest).toHaveBeenCalledExactlyOnceWith("openai", "schema");
  });

  it("sends and stores only through the runner", async () => {
    send.mockRejectedValue(new AppFailure({ code: "policy", reason: "consent_missing" }));

    await expect(run()).rejects.toBeInstanceOf(AppFailure);
    expect(test).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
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
