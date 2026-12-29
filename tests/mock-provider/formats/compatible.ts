/** Chat completions, as many servers copy them from OpenAI. */
import type { MockAnswer, MockFormat, MockReply } from "../format";
import { frame, partsOf, textOf } from "../text";

const chunk = (delta: object, finish_reason: string | null = null) => ({
  id: "chatcmpl-mock",
  object: "chat.completion.chunk",
  choices: [{ index: 0, delta, finish_reason }],
});

const FINISH = { complete: "stop", "cut-off": "length", refusal: "stop" } as const;

function streamOf(answer: MockAnswer): MockReply {
  const field = answer.end === "refusal" ? "refusal" : "content";
  const chunks = [
    chunk({ role: "assistant", content: "" }),
    ...partsOf(textOf(answer)).map((part) => chunk({ [field]: part })),
    chunk({}, FINISH[answer.end]),
  ];
  return {
    status: 200,
    contentType: "text/event-stream",
    chunks: [...chunks.map((one) => frame(one)), "data: [DONE]\n\n"],
    filler: frame(chunk({ content: "more " })),
  };
}

const error = (status: number, code: string) => ({
  status,
  body: { error: { message: "A made-up error text.", type: "invalid_request_error", code } },
});

export const compatible: MockFormat = {
  name: "compatible",
  matches: ({ path }) => /\/chat\/completions$/.test(path),
  answer: (_request, answer) => streamOf(answer),
  errors: {
    E1: error(401, "invalid_api_key"),
    E2: error(404, "model_not_found"),
    E3: error(429, "insufficient_quota"),
    E6: error(500, "server_error"),
    E7: error(429, "rate_limit_exceeded"),
    E14: error(400, "context_length_exceeded"),
  },
};

const reply = (contentType: string, text: string): MockReply => ({
  status: 200,
  contentType,
  chunks: [text],
});
const MODELS = reply("application/json", JSON.stringify({ models: [{ name: "made-up" }] }));
const VERSION = reply("application/json", JSON.stringify({ version: "0.7.0" }));

/** For `imitate`. What Ollama says at the paths that tell what it is. */
export const asOllama: NonNullable<MockFormat["facts"]> = ({ path }) => {
  if (path === "/") return reply("text/plain", "Ollama is running");
  if (path === "/api/version") return VERSION;
  return path === "/api/tags" ? MODELS : null;
};

/** For `imitate`. KoboldCpp copies Ollama's paths, but not the text at the root (RS-01). */
export const asKoboldCpp: NonNullable<MockFormat["facts"]> = (request) =>
  request.path === "/"
    ? reply("text/html", "<!doctype html><title>A made-up local server</title>")
    : asOllama(request);
