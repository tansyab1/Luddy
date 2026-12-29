import { describe, expect, it, vi } from "vitest";
import { gemini } from "@/features/providers/infrastructure/gemini";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { describeProvider, KEY, REQUEST } from "./suite";

const ORIGIN = "https://generativelanguage.googleapis.com";

describeProvider({
  provider: "gemini",
  create: gemini,
  origin: ORIGIN,
  errors: ["E1", "E2", "E3", "E6", "E7", "E10", "E14"],
  checkBody: (body) => {
    expect(body).toMatchObject({
      // Gemini keeps every interaction by default (SR-20).
      store: false,
      stream: true,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: { type: "object" },
      },
    });
    expect(Object.keys(body).sort()).toEqual([
      "input",
      "model",
      "response_format",
      "store",
      "stream",
      "system_instruction",
    ]);
  },
});

/** Written as in Google's documentation of the Interactions API. */
describe("gemini: requests, events and errors", () => {
  const transport = vi.fn();
  const generate = () =>
    gemini({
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
    transport.mockResolvedValue(new Response(`${body}event: done\ndata: [DONE]\n\n`));
    return generate();
  };
  const start = (index: number, type: string) => ({
    event_type: "step.start",
    index,
    step: { type },
  });
  const delta = (index: number, text: string, type = "text") => ({
    event_type: "step.delta",
    index,
    delta: { type, text },
  });
  const completed = (status = "completed") => ({
    event_type: "interaction.completed",
    interaction: { status },
  });

  it("goes to the fixed address, with the key in its own header and never in the address", async () => {
    await answerWith(start(0, "model_output"), delta(0, "fine"), completed());

    const [url, init] = transport.mock.lastCall as [string, RequestInit];
    expect(url).toBe(`${ORIGIN}/v1beta/interactions`);
    expect(Object.fromEntries(init.headers as Headers)).toEqual({
      "content-type": "application/json",
      "x-goog-api-key": KEY,
    });
    expect(JSON.parse(init.body as string)).toMatchObject({
      system_instruction: REQUEST.instructions,
      input: REQUEST.input,
    });
  });

  it("only the text of the model's output counts, and unknown events are skipped", async () => {
    const { text } = await answerWith(
      { event_type: "interaction.created", interaction: { status: "in_progress" } },
      start(0, "thought"),
      delta(0, "a thought"),
      start(1, "model_output"),
      delta(1, "the "),
      delta(1, "a summary", "thought_summary"),
      { event_type: "something_new" },
      delta(1, "answer"),
      completed(),
    );

    expect(text).toBe("the answer");
  });

  it.each(["incomplete", "failed", "cancelled", "requires_action", "something_new"])(
    "an interaction that is %s is E9, even if it holds text",
    async (status) => {
      const answer = answerWith(start(0, "model_output"), delta(0, "{}"), completed(status));

      await expect(answer).rejects.toMatchObject({ error: { code: "E9", provider: "gemini" } });
    },
  );

  it.each([
    ["without text", [completed()]],
    ["that ends early", [start(0, "model_output"), delta(0, "{}")]],
    ["of another shape", [{ noType: true }]],
  ])("an answer %s is E9", async (_name, events) => {
    await expect(answerWith(...events)).rejects.toMatchObject({ error: { code: "E9" } });
  });

  it.each([
    ["safety", "E10"],
    ["recitation", "E10"],
    ["language", "E10"],
    ["prohibited_content", "E10"],
    ["spii", "E10"],
    ["blocklist", "E10"],
    ["content_blocked", "E10"],
    ["api_error", "E6"],
    ["service_unavailable", "E6"],
    ["deadline_exceeded", "E6"],
    ["rate_limit_exceeded", "E7"],
    ["quota_exceeded", "E7"],
    ["authentication", "E1"],
    ["model_not_found", "E2"],
    ["malformed_function_call", "E9"],
  ])("an error in the stream, %s, is %s", async (code, expected) => {
    const event = { event_type: "error", error: { code, message: "made up" } };

    await expect(answerWith(event)).rejects.toMatchObject({ error: { code: expected } });
  });

  it.each([
    [400, "invalid_request", "API key not valid. Please pass a valid API key.", "E1"],
    [400, "invalid_request", "made up", "E9"],
    [400, "failed_precondition", "made up", "E9"],
    [403, "permission_denied", "made up", "E1"],
    [429, "quota_exceeded", "made up", "E7"],
    [500, "api_error", "made up", "E6"],
  ])("status %i with %s and '%s' is %s", async (status, code, message, expected) => {
    const body = JSON.stringify({ error: { code, message } });
    transport.mockResolvedValue(new Response(body, { status }));

    await expect(generate()).rejects.toMatchObject({ error: { code: expected } });
  });
});
