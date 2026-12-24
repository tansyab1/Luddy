import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import { ollama } from "@/features/providers/infrastructure/ollama";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { CLOUD_MODEL, LOCAL_MODEL } from "../mock-provider/formats/ollama";
import { describeProvider, PRIVATE_TEXT, REQUEST } from "./suite";

const ORIGIN = "http://127.0.0.1:11434";

describeProvider({
  provider: "ollama",
  create: ollama,
  origin: ORIGIN,
  // Ollama has no field for a refusal, so the shared case for it is not one of its errors.
  errors: ["E1", "E2", "E3", "E6", "E7", "E12", "E14"],
  unreachable: { online: "E11", offline: "E11" },
  key: "never",
  canRefuse: false,
  facts: ["GET /api/tags", "POST /api/show"],
  context: { model: LOCAL_MODEL, modelFact: "local" },
  checkBody: (body) => {
    expect(body).toMatchObject({
      stream: true,
      truncate: false,
      shift: false,
      options: { num_ctx: 8192 },
      format: { type: "object" },
    });
    expect(Object.keys(body).sort()).toEqual([
      "format",
      "messages",
      "model",
      "options",
      "shift",
      "stream",
      "truncate",
    ]);
  },
});

/** Written as in Ollama's documentation and source. No real Ollama was asked. */
describe("ollama: models, requests and answers", () => {
  type Reply = Readonly<{ status?: number; body: unknown }>;
  const LOCAL = { name: LOCAL_MODEL };
  const show = (length?: number) => ({
    model_info: {
      "general.architecture": "mock",
      ...(length && { "mock.context_length": length }),
    },
  });
  const chunk = (content: string, last: object = { done: false }) => ({
    message: { role: "assistant", content },
    ...last,
  });
  const DONE = { done: true, done_reason: "stop" };

  let replies: Record<string, Reply | (() => Reply)>;
  const transport = vi.fn((url: string, init: RequestInit) => {
    void init;
    const { pathname } = new URL(url);
    const found = replies[pathname];
    const { status = 200, body } = (typeof found === "function" ? found() : found) ?? { body: {} };
    const text = Array.isArray(body)
      ? body.map((line) => `${JSON.stringify(line)}\n`).join("")
      : JSON.stringify(body);
    return Promise.resolve(new Response(text, { status }));
  });
  const withKey = vi.fn();

  const adapter = () =>
    ollama({
      fetch: createGuardedFetch(transport),
      hasAccess: () => Promise.resolve(true),
      isOnline: () => true,
    });
  const contextWith = (change: Partial<CallContext> = {}): CallContext => ({
    model: LOCAL_MODEL,
    baseUrl: ORIGIN,
    signal: new AbortController().signal,
    withKey,
    modelFact: "local",
    jsonMode: null,
    ...change,
  });
  const generate = (change?: Partial<CallContext>) =>
    adapter().generate(REQUEST, contextWith(change));
  const sent = () =>
    transport.mock.calls.map(([url, init]) => ({
      path: new URL(url).pathname,
      text: typeof init.body === "string" ? init.body : "",
    }));
  const chatBody = () =>
    JSON.parse(sent().find(({ path }) => path === "/api/chat")?.text ?? "null") as Record<
      string,
      unknown
    >;
  const sentText = () => sent().some(({ text }) => text.includes(PRIVATE_TEXT));

  beforeEach(() => {
    transport.mockClear();
    withKey.mockReset();
    replies = {
      "/api/tags": { body: { models: [LOCAL] } },
      "/api/show": { body: show(131_072) },
      "/api/chat": { body: [chunk('{"text":"fine"}'), chunk("", DONE)] },
    };
  });

  it.each([
    ["a large model", 131_072, 8192],
    ["a small model", 4096, 4096],
    ["a model that does not say", undefined, 8192],
  ])("the context size of %s", async (_name, length, expected) => {
    replies["/api/show"] = { body: show(length) };
    await generate();

    expect(chatBody().options).toEqual({ num_ctx: expected });
  });

  it("asks about the model without any text of the user", async () => {
    await generate();

    expect(sent().slice(0, 2)).toEqual([
      { path: "/api/tags", text: "" },
      { path: "/api/show", text: JSON.stringify({ model: LOCAL_MODEL }) },
    ]);
    expect(withKey).not.toHaveBeenCalled();
  });

  it("a cloud model gets the shape in its instructions, because it cannot take a schema", async () => {
    replies["/api/tags"] = {
      body: { models: [{ name: CLOUD_MODEL, remote_host: "https://made-up.invalid" }] },
    };
    await generate({ model: CLOUD_MODEL, modelFact: "cloud" });

    const body = chatBody();
    expect(body).not.toHaveProperty("format");
    const [system, user] = body.messages as { role: string; content: string }[];
    expect(system?.content).toContain(REQUEST.instructions);
    expect(system?.content).toContain(JSON.stringify(REQUEST.answer.schema));
    expect(user).toEqual({ role: "user", content: PRIVATE_TEXT });
  });

  it("a model without a schema may put its answer in a code block", async () => {
    replies["/api/tags"] = { body: { models: [{ name: CLOUD_MODEL, remote_model: "made-up" }] } };
    replies["/api/chat"] = { body: [chunk('```json\n{"text":"fine"}\n```\n'), chunk("", DONE)] };

    const { text } = await generate({ model: CLOUD_MODEL, modelFact: "cloud" });
    expect(text).toBe('{"text":"fine"}');
  });

  it.each([
    ["became a cloud model", [{ name: LOCAL_MODEL, remote_host: "https://made-up.invalid" }]],
    ["got a remote model", [{ name: LOCAL_MODEL, remote_model: "made-up" }]],
    ["is gone", []],
  ])("nothing is sent if the model %s after the user saw the line", async (_name, models) => {
    replies["/api/tags"] = { body: { models } };

    await expect(generate()).rejects.toMatchObject({
      error: { code: "policy", reason: "destination_changed" },
    });
    expect(sentText()).toBe(false);
  });

  it("on another computer the line promises nothing, so the list decides only the format", async () => {
    await generate({ baseUrl: "https://ollama.invalid", modelFact: "unknown" });

    expect(chatBody()).toHaveProperty("format");
  });

  it("a model that is not in the list is sent to if the user saw exactly that", async () => {
    replies["/api/tags"] = { body: { models: [] } };
    await generate({ modelFact: "unknown" });

    expect(sentText()).toBe(true);
  });

  it.each([
    ["the details", "/api/show"],
    ["the chat", "/api/chat"],
  ])("403 for %s of a local model is E12", async (_name, path) => {
    replies[path] = { status: 403, body: { error: "" } };

    await expect(generate()).rejects.toMatchObject({ error: { code: "E12", provider: "ollama" } });
  });

  it("403 for a cloud model is not a blocked origin", async () => {
    replies["/api/tags"] = { body: { models: [{ name: CLOUD_MODEL }] } };
    replies["/api/chat"] = { status: 403, body: { error: "made up" } };
    const work = generate({ model: CLOUD_MODEL, modelFact: "cloud" });

    await expect(work).rejects.toMatchObject({ error: { code: "E9" } });
  });

  it.each([
    [400, "the input exceeds the CONTEXT LENGTH", "E14"],
    [400, "request exceeds the available context size", "E14"],
    [400, "made up", "E9"],
    [500, "made up", "E6"],
  ])("status %i with '%s' is %s", async (status, error, code) => {
    replies["/api/chat"] = { status, body: { error } };

    await expect(generate()).rejects.toMatchObject({ error: { code } });
  });

  it.each([
    ["an error about the context length", [{ error: "the Context Length is made up" }], "E14"],
    ["another error", [chunk("{"), { error: "made up" }], "E9"],
    ["no last line", [chunk('{"text":"fine"}')], "E9"],
    [
      "a last line that says it was cut off",
      [chunk("{}", { done: true, done_reason: "length" })],
      "E9",
    ],
    [
      "a last line because the model was unloaded",
      [chunk("", { done: true, done_reason: "unload" })],
      "E9",
    ],
    ["no text", [chunk("", DONE)], "E9"],
    ["another shape", [{ message: "made up" }], "E9"],
  ])("a stream with %s is an error", async (_name, body, code) => {
    replies["/api/chat"] = { body };

    await expect(generate()).rejects.toMatchObject({ error: { code } });
  });

  it("a last line without a reason, as from older versions, is whole", async () => {
    replies["/api/chat"] = { body: [chunk('{"text":"fine"}'), chunk("", { done: true })] };

    expect((await generate()).text).toBe('{"text":"fine"}');
  });

  it.each([
    ["no list", { body: { made: "up" } }],
    ["no JSON", { body: "x" }],
  ])("a list of models that is %s is E9, and nothing is sent", async (_name, reply) => {
    replies["/api/tags"] = reply;

    await expect(generate()).rejects.toMatchObject({ error: { code: "E9" } });
    expect(sentText()).toBe(false);
  });

  it("a list without models is empty", async () => {
    replies["/api/tags"] = { body: { models: null } };

    expect(await adapter().listModels?.(contextWith())).toEqual([]);
  });

  it("the test gives the models and where each one runs", async () => {
    replies["/api/tags"] = {
      body: {
        models: [
          LOCAL,
          { name: CLOUD_MODEL },
          { name: "made-up", remote_model: "x" },
          { name: "" },
        ],
      },
    };
    replies["/api/chat"] = { body: [chunk('{"ok":true}'), chunk("", DONE)] };

    expect(await adapter().test(contextWith())).toEqual({
      models: [
        { name: LOCAL_MODEL, runs: "local" },
        { name: CLOUD_MODEL, runs: "cloud" },
        { name: "made-up", runs: "cloud" },
      ],
    });
  });
});
