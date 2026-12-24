import { describe, expect, it, vi } from "vitest";
import { anthropic } from "@/features/providers/infrastructure/anthropic";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { describeProvider, KEY, REQUEST } from "./suite";

const ORIGIN = "https://api.anthropic.com";

describeProvider({
  provider: "anthropic",
  create: anthropic,
  origin: ORIGIN,
  errors: ["E1", "E2", "E3", "E6", "E7", "E8", "E14"],
  checkBody: (body) => {
    expect(body).toMatchObject({
      stream: true,
      output_config: { format: { type: "json_schema", schema: { type: "object" } } },
    });
    // No tools: the model can do nothing but write. No sampling fields: current models refuse them.
    expect(Object.keys(body).sort()).toEqual([
      "max_tokens",
      "messages",
      "model",
      "output_config",
      "stream",
      "system",
    ]);
  },
});

/** Written as in Anthropic's documentation of streaming and errors. */
describe("anthropic: requests, events and errors", () => {
  const transport = vi.fn();
  const generate = () =>
    anthropic({
      fetch: createGuardedFetch(transport),
      hasAccess: () => Promise.resolve(true),
      isOnline: () => true,
    }).generate(REQUEST, {
      model: "made-up-model",
      baseUrl: "https://elsewhere.invalid",
      signal: new AbortController().signal,
      withKey: (_origin, work) => work(KEY),
      modelFact: "unknown",
      jsonMode: null,
    });
  const answerWith = (...events: object[]) => {
    const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
    transport.mockResolvedValue(new Response(body));
    return generate();
  };
  const refuseWith = (status: number, error: object) => {
    transport.mockResolvedValue(new Response(JSON.stringify({ type: "error", error }), { status }));
    return generate();
  };
  const start = (index: number, type: string) => ({
    type: "content_block_start",
    index,
    content_block: { type },
  });
  const text = (index: number, words: string) => ({
    type: "content_block_delta",
    index,
    delta: { type: "text_delta", text: words },
  });
  const stop = (reason: string | null) => ({
    type: "message_delta",
    delta: { stop_reason: reason },
  });
  const end = { type: "message_stop" };

  it("goes to the fixed address with the headers that a browser request needs", async () => {
    await answerWith(text(0, "fine"), stop("end_turn"), end);

    const [url, init] = transport.mock.lastCall as [string, RequestInit];
    expect(url).toBe(`${ORIGIN}/v1/messages`);
    expect(Object.fromEntries(init.headers as Headers)).toEqual({
      "anthropic-dangerous-direct-browser-access": "true",
      "anthropic-version": "2026-10-21",
      "content-type": "application/json",
      "x-api-key": KEY,
    });
  });

  it("keeps Luddy's rules apart from the text of other people", async () => {
    await answerWith(text(0, "fine"), stop("end_turn"), end);

    const [, init] = transport.mock.lastCall as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({
      system: REQUEST.instructions,
      messages: [{ role: "user", content: REQUEST.input }],
      output_config: { format: { schema: REQUEST.answer.schema } },
    });
  });

  it("only the text counts, not the thinking, and unknown events are skipped", async () => {
    const answer = await answerWith(
      { type: "message_start", message: {} },
      start(0, "thinking"),
      { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hm" } },
      { type: "something_new" },
      { type: "ping" },
      start(1, "text"),
      text(1, "the "),
      { type: "content_block_delta", index: 1, delta: { type: "new_delta" } },
      text(1, "answer"),
      stop(null),
      stop("end_turn"),
      end,
    );

    expect(answer.text).toBe("the answer");
  });

  it.each([
    ["max_tokens", "E9"],
    ["model_context_window_exceeded", "E9"],
    ["server_timeout", "E9"],
    ["schema_enforcement_failed", "E9"],
    ["pause_turn", "E9"],
    ["tool_use", "E9"],
    ["something_new", "E9"],
    ["refusal", "E10"],
  ])("an answer that stopped with %s is %s, even if it holds text", async (reason, code) => {
    await expect(answerWith(text(0, "{}"), stop(reason), end)).rejects.toMatchObject({
      error: { code, provider: "anthropic" },
    });
  });

  it.each([
    ["without a stop reason", [text(0, "{}"), end]],
    ["without text", [stop("end_turn"), end]],
    ["that ends early", [text(0, "{}"), stop("end_turn")]],
    ["of another shape", [{ noType: true }]],
  ])("an answer %s is E9", async (_name, events) => {
    await expect(answerWith(...events)).rejects.toMatchObject({ error: { code: "E9" } });
  });

  it.each([
    ["overloaded_error", "E6"],
    ["api_error", "E6"],
    ["timeout_error", "E6"],
    ["rate_limit_error", "E7"],
    ["authentication_error", "E1"],
    ["something_new", "E9"],
  ])("an error in the stream, %s, is %s", async (type, code) => {
    const event = { type: "error", error: { type, message: "made up" } };

    await expect(answerWith(text(0, "{"), event)).rejects.toMatchObject({ error: { code } });
  });

  const invalid = (message: string) => ({ type: "invalid_request_error", message });
  const limited = (error_code: string) => ({
    type: "rate_limit_error",
    message: "made up",
    details: { error_code },
  });

  it.each([
    ["an account problem", 403, { type: "permission_error", message: "made up" }, "E1"],
    ["the cap of the tier", 429, limited("enforced_spend_limit_reached"), "E3"],
    ["the cap of the contract", 429, limited("contract_spend_limit_reached"), "E3"],
    ["another limit", 429, limited("ramp_limit_exceeded"), "E7"],
    [
      "the user's own spend limit",
      400,
      invalid("You have reached your specified API usage limits. Made up."),
      "E3",
    ],
    [
      "the spend limit of a workspace",
      400,
      invalid("You have reached your specified workspace API usage limits. Made up."),
      "E3",
    ],
    ["another wrong request", 400, invalid("made up"), "E9"],
    ["a server error", 500, { type: "api_error", message: "made up" }, "E6"],
    // The message counts only where the documentation gives it a meaning.
    ["a missing model", 404, invalid("CORS requests are not allowed"), "E2"],
  ])("%s, status %i", async (_name, status, error, code) => {
    await expect(refuseWith(status, error)).rejects.toMatchObject({ error: { code } });
  });
});
