import { describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import { openai } from "@/features/providers/infrastructure/openai";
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
  const generate = () => {
    const adapter = openai({
      fetch: createGuardedFetch(transport),
      hasAccess: () => Promise.resolve(true),
      isOnline: () => true,
    });
    const context: CallContext = {
      model: "made-up-model",
      baseUrl: "https://elsewhere.invalid",
      signal: new AbortController().signal,
      withKey: (_origin, work) => work(KEY),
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
});
