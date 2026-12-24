import { beforeEach, expect, it, vi } from "vitest";
import { providerFailure } from "../domain/errors";
import type { CallContext, ModelInfo } from "../domain/provider";
import { createModelList } from "./model-list";

const list = vi.fn<(context: CallContext) => Promise<readonly ModelInfo[]>>();
const ask = (baseUrl = "http://localhost:11434") => createModelList(list)({ baseUrl });

beforeEach(() => {
  list.mockReset().mockResolvedValue([{ name: "model-a:8b", runs: "local" }]);
});

it("asks the address once, without a model and without a key", async () => {
  expect(await ask()).toEqual({ models: [{ name: "model-a:8b", runs: "local" }] });

  expect(list).toHaveBeenCalledOnce();
  const [context] = list.mock.lastCall ?? [];
  expect(context).toMatchObject({ baseUrl: "http://localhost:11434", model: "" });
  await expect(context?.withKey("http://localhost:11434", vi.fn())).rejects.toThrow();
});

it.each(["http://a.invalid", "https://www.linkedin.com", "https://u@a.invalid"])(
  "does not ask %s",
  async (baseUrl) => {
    await expect(ask(baseUrl)).rejects.toMatchObject({ error: { reason: "address_refused" } });
    expect(list).not.toHaveBeenCalled();
  },
);

it("gives at most as many names as the contract takes, and none that is too long", async () => {
  const many = Array.from({ length: 300 }, (_, index) => ({
    name: `m-${index}`,
    runs: "local" as const,
  }));
  list.mockResolvedValue([{ name: "x".repeat(201), runs: "cloud" }, ...many]);
  const { models } = await ask();

  expect(models).toHaveLength(200);
  expect(models[0]?.name).toBe("m-0");
});

it("passes on why Ollama did not answer", async () => {
  const error = providerFailure("ollama", { code: "E13", reason: "no_access" });
  list.mockRejectedValue(error);

  await expect(ask()).rejects.toBe(error);
});

it("an Ollama that never answers is one that cannot be reached", async () => {
  vi.useFakeTimers();
  list.mockImplementation(
    ({ signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason as Error));
      }),
  );
  const answer = expect(ask()).rejects.toMatchObject({
    error: { code: "E11", provider: "ollama" },
  });
  await vi.runAllTimersAsync();
  await answer;
  vi.useRealTimers();
});
