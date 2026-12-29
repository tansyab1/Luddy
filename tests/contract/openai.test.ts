import { describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import { openai } from "@/features/providers/infrastructure/openai";
import { AppFailure } from "@/shared/messaging/errors";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { describeProvider, KEY, REQUEST } from "./suite";

const ORIGIN = "https://api.openai.com";

describeProvider({
  provider: "openai",
  create: openai,
  origin: ORIGIN,
  errors: ["E1", "E2", "E3", "E6", "E7", "E14"],
  checkBody: (body) => {
    expect(body).toMatchObject({
      store: false,
      stream: true,
      text: { format: { type: "json_schema", strict: true } },
    });
    expect(Object.keys(body).sort()).toEqual([
      "input",
      "instructions",
      "model",
      "store",
      "stream",
      "text",
    ]);
  },
});

/** Events that the mock does not send, written as in OpenAI's reference. */
describe("openai: events of the stream", () => {
  const transport = vi.fn();
  const generate = (signal = new AbortController().signal) => {
    const adapter = openai({
      fetch: createGuardedFetch(transport),
      hasAccess: () => Promise.resolve(true),
      isOnline: () => true,
    });
    const context: CallContext = {
      model: "made-up-model",
      baseUrl: "https://elsewhere.invalid",
      signal,
      withKey: (_origin, work) => work(KEY),
      modelFact: "unknown",
      jsonMode: null,
    };
    return adapter.generate(REQUEST, context);
  };
  const answerWith = (...events: object[]) => {
    const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
    transport.mockResolvedValue(new Response(body));
    return generate();
  };
  const message = (text: string, phase?: string) => ({
    type: "message",
    ...(phase && { phase }),
    content: [{ type: "output_text", text }],
  });
  const completed = (...output: object[]) => ({
    type: "response.completed",
    response: { status: "completed", output },
  });

  it("only the final answer counts, not the remarks before it or the reasoning", async () => {
    const { text } = await answerWith(
      { type: "response.output_text.delta", delta: "partial" },
      { type: "response.something_new" },
      completed(
        { type: "reasoning", summary: [] },
        message("a remark", "commentary"),
        message("the answer", "final_answer"),
      ),
    );

    expect(text).toBe("the answer");
  });

  it.each([
    [{ type: "response.failed", response: { error: { code: "server_error" } } }, "E6"],
    [{ type: "response.failed", response: { error: { code: "rate_limit_exceeded" } } }, "E7"],
    [{ type: "response.failed", response: { error: null } }, "E9"],
    [{ type: "error", code: "context_length_exceeded", message: "made up" }, "E14"],
    [{ type: "error", code: null, message: "made up" }, "E9"],
    [{ type: "response.incomplete", response: {} }, "E9"],
    [
      {
        type: "response.incomplete",
        response: { incomplete_details: { reason: "content_filter" } },
      },
      "E10",
    ],
    [completed(), "E9"],
    [completed(message("")), "E9"],
    [{ type: "response.completed" }, "E9"],
    [{ noType: true }, "E9"],
  ])("%j is %s", async (event, code) => {
    await expect(answerWith(event)).rejects.toMatchObject({ error: { code, provider: "openai" } });
  });

  it("text that is no JSON is E9", async () => {
    transport.mockResolvedValue(new Response("data: made up\n\n"));

    await expect(generate()).rejects.toMatchObject({ error: { code: "E9" } });
  });

  it("the address is fixed, whatever the settings say", async () => {
    await answerWith(completed(message("fine")));

    expect(transport).toHaveBeenLastCalledWith(`${ORIGIN}/v1/responses`, expect.anything());
  });

  it.each([
    ["no JSON", "<html>made up</html>"],
    ["another shape", '{"error":"made up"}'],
  ])("an error status with %s in its body still has its code", async (_name, body) => {
    transport.mockResolvedValue(new Response(body, { status: 503 }));

    await expect(generate()).rejects.toMatchObject({ error: { code: "E6" } });
  });

  const cutOff = () =>
    new ReadableStream<Uint8Array>({
      start: (body) => body.enqueue(new TextEncoder().encode('{"error":')),
      pull: (body) => body.error(new Error("made up")),
    });
  const notUtf8 = () => new Uint8Array([0x7b, 0xff, 0xfe]);
  const tooLarge = () => "x".repeat(2 * 1024 * 1024 + 1);

  it.each([
    ["cut off", 401, cutOff, "E1"],
    ["cut off", 500, cutOff, "E6"],
    ["not UTF-8", 500, notUtf8, "E6"],
    ["too large", 429, tooLarge, "E7"],
    ["cut off", 400, cutOff, "E9"],
  ])("an error body that is %s leaves status %i its meaning", async (_name, status, body, code) => {
    transport.mockResolvedValue(new Response(body(), { status }));

    await expect(generate()).rejects.toMatchObject({ error: { code, provider: "openai" } });
  });

  it.each([
    ["cancel", undefined, { name: "NetworkFailure", reason: "aborted" }],
    [
      "the time limit",
      new AppFailure({ code: "E4", reason: "time_limit" }),
      { error: { code: "E4", provider: "openai" } },
    ],
  ])("%s while an error body is read stays what it is", async (_name, reason, expected) => {
    const controller = new AbortController();
    // As with a real request, stopping it also ends its body.
    const pull = vi.fn(
      (body: ReadableStreamDefaultController) =>
        new Promise<void>((resolve) => {
          controller.signal.addEventListener("abort", () => {
            body.error(controller.signal.reason);
            resolve();
          });
        }),
    );
    transport.mockResolvedValue(new Response(new ReadableStream({ pull }), { status: 401 }));
    const work = generate(controller.signal);
    await vi.waitFor(() => expect(pull).toHaveBeenCalled());
    controller.abort(reason);

    await expect(work).rejects.toMatchObject(expected);
  });
});
