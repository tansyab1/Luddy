/** Ollama's own API: its models, one model's details, and a chat as lines of JSON. */
import type { MockAnswer, MockFormat, MockReply } from "../format";
import { partsOf, textOf } from "../text";

export const LOCAL_MODEL = "made-up-model:8b";
export const CLOUD_MODEL = "made-up-model:120b-cloud";

const json = (body: unknown): MockReply => ({
  status: 200,
  contentType: "application/json",
  chunks: [JSON.stringify(body)],
});

const MODELS = [
  { name: LOCAL_MODEL, model: LOCAL_MODEL, size: 1, digest: "made-up" },
  {
    name: CLOUD_MODEL,
    model: CLOUD_MODEL,
    remote_model: "made-up-model:120b",
    remote_host: "https://made-up.invalid",
  },
];
const DETAILS = {
  model_info: { "general.architecture": "mock", "mock.context_length": 32_768 },
  capabilities: ["completion"],
};

const line = (part: object) => `${JSON.stringify({ model: LOCAL_MODEL, ...part })}\n`;
const delta = (content: string) => line({ message: { role: "assistant", content }, done: false });

function streamOf(answer: MockAnswer): MockReply {
  const message = { role: "assistant", content: "" };
  const done_reason = answer.end === "cut-off" ? "length" : "stop";
  return {
    status: 200,
    contentType: "application/x-ndjson",
    chunks: [
      line({ message: { ...message, thinking: "A made-up thought." }, done: false }),
      ...partsOf(textOf(answer)).map(delta),
      line({ message, done: true, done_reason }),
    ],
    filler: delta("more "),
  };
}

const error = (status: number, text: string) => ({ status, body: { error: text } });

export const ollama: MockFormat = {
  name: "ollama",
  matches: ({ path }) => /^\/api\/(?:chat|tags|show)$/.test(path),
  facts: ({ path }) => {
    if (path === "/api/tags") return json({ models: MODELS });
    return path === "/api/show" ? json(DETAILS) : null;
  },
  answer: (_request, answer) => streamOf(answer),
  errors: {
    E1: error(401, "unauthorized"),
    E2: error(404, "model 'made-up' not found"),
    E3: error(402, "payment required"),
    E6: error(503, "server busy"),
    E7: error(429, "too many requests"),
    E12: error(403, ""),
    E14: error(
      400,
      "the prompt is longer than the context length currently available to the model; made up",
    ),
  },
};
