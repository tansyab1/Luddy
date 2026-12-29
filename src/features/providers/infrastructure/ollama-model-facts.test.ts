import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { createReadModelFact } from "./ollama-model-facts";

const transport = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const hasAccess = vi.fn<(origin: string) => Promise<boolean>>();
const read = (model = "model-a:8b", baseUrl = "http://localhost:11434") =>
  createReadModelFact({ fetch: createGuardedFetch(transport), hasAccess, isOnline: () => true })({
    model,
    baseUrl,
  });
const answer = (body: unknown, status = 200) =>
  transport.mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  transport.mockReset();
  hasAccess.mockReset().mockResolvedValue(true);
  answer({ models: [{ name: "model-a:8b" }, { name: "model-b", remote_host: "made up" }] });
});
afterEach(() => vi.useRealTimers());

it.each([
  ["model-a:8b", "local"],
  ["model-b", "cloud"],
  ["model-c:cloud", "cloud"],
  ["model-c:120b-CLOUD", "cloud"],
  ["model-c", "unknown"],
])("%s is %s", async (model, fact) => {
  expect(await read(model)).toBe(fact);
  const [url, init] = transport.mock.lastCall ?? ["", {}];
  expect(url).toBe("http://localhost:11434/api/tags");
  expect(init).toMatchObject({ method: "GET" });
  expect(init.body).toBeUndefined();
  expect([...(init.headers as Headers)]).toEqual([]);
});

it("one sign is enough if a name is listed twice", async () => {
  answer({ models: [{ name: "model-a:8b" }, { name: "model-a:8b", remote_model: "made up" }] });

  expect(await read()).toBe("cloud");
});

it.each([
  ["an error", () => answer({ models: [{ name: "model-a:8b" }] }, 500)],
  ["another shape", () => answer({ models: "made up" })],
  ["no answer", () => transport.mockRejectedValue(new TypeError("made up"))],
  ["no access", () => hasAccess.mockResolvedValue(false)],
])("with %s nobody knows", async (_name, prepare) => {
  prepare();

  expect(await read()).toBe("unknown");
});

it("does not wait longer than two seconds", async () => {
  const stop = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(stop.signal);
  transport.mockImplementation(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("made up")));
        stop.abort();
      }),
  );

  expect(await read()).toBe("unknown");
  expect(timeout).toHaveBeenCalledExactlyOnceWith(2000);
  timeout.mockRestore();
});

it("does not ask an Ollama on another computer, whose line promises nothing", async () => {
  expect(await read("model-a:8b", "https://ollama.invalid")).toBe("unknown");
  expect(await read("model-a:8b", "not an address")).toBe("unknown");
  expect(transport).not.toHaveBeenCalled();
});
