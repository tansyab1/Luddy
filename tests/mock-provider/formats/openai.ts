/** OpenAI Responses: streaming, structured output and `web_search`. */
import type { MockAnswer, MockFormat, MockReply } from "../format";

const SHORTEST_PART = 12;
const MOST_PARTS = 50;
const USAGE = { input_tokens: 10, output_tokens: 20, total_tokens: 30 };

type Asked = Readonly<{ model: string; stream: boolean; tools: readonly { type?: string }[] }>;
type Event = Readonly<{ type: string } & Record<string, unknown>>;

const askedOf = (body: unknown): Asked => {
  const known = (typeof body === "object" ? body : null) as Partial<Asked> | null;
  return {
    model: known?.model ?? "mock-model",
    stream: known?.stream === true,
    tools: known?.tools ?? [],
  };
};

const textOf = ({ content, end }: MockAnswer) => {
  const text = typeof content === "string" ? content : JSON.stringify(content);
  return end === "cut-off" ? text.slice(0, Math.floor(text.length / 2)) : text;
};

const partsOf = (text: string) => {
  const size = Math.max(SHORTEST_PART, Math.ceil(text.length / MOST_PARTS));
  return Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
    text.slice(index * size, (index + 1) * size),
  );
};

const searchCall = (sources: MockAnswer["sources"]) => ({
  id: "ws_mock",
  type: "web_search_call",
  status: "completed",
  action: {
    type: "search",
    query: "a made-up query",
    sources: sources.map(({ url }) => ({ type: "url", url })),
  },
});

const messagePart = (text: string, sources: MockAnswer["sources"], isRefusal: boolean) =>
  isRefusal
    ? { type: "refusal", refusal: text }
    : {
        type: "output_text",
        text,
        annotations: sources.map((source) => ({
          type: "url_citation",
          start_index: 0,
          end_index: text.length,
          ...source,
        })),
      };

function responseOf(asked: Asked, answer: MockAnswer) {
  const isSearch = asked.tools.some(({ type }) => type?.startsWith("web_search"));
  const sources = isSearch ? answer.sources : [];
  const isCutOff = answer.end === "cut-off";
  const status = isCutOff ? "incomplete" : "completed";
  const message = {
    id: "msg_mock",
    type: "message",
    role: "assistant",
    status,
    content: [messagePart(textOf(answer), sources, answer.end === "refusal")],
  };
  return {
    id: "resp_mock",
    object: "response",
    status,
    error: null,
    incomplete_details: isCutOff ? { reason: "max_output_tokens" } : null,
    model: asked.model,
    output: isSearch ? [searchCall(sources), message] : [message],
    usage: USAGE,
  };
}

type Response = ReturnType<typeof responseOf>;

/** The events of one output item: a search, or the message with its text in parts. */
function eventsOfItem(item: Response["output"][number], output_index: number): Event[] {
  const place = { output_index, item_id: item.id };
  const start = { type: "response.output_item.added", output_index, item };
  const done = { type: "response.output_item.done", output_index, item };
  if (!("content" in item)) {
    const steps = ["in_progress", "searching", "completed"];
    return [
      { ...start, item: { ...item, status: "in_progress" } },
      ...steps.map((step) => ({ type: `response.web_search_call.${step}`, ...place })),
      done,
    ];
  }
  const parts = item.content.flatMap((part, content_index): Event[] => {
    const at = { ...place, content_index };
    const [name, text] =
      "refusal" in part ? ["refusal", part.refusal ?? ""] : ["output_text", part.text ?? ""];
    const field = name === "refusal" ? "refusal" : "text";
    return [
      { type: "response.content_part.added", ...at, part: { ...part, [field]: "" } },
      ...partsOf(text).map((delta) => ({ type: `response.${name}.delta`, ...at, delta })),
      { type: `response.${name}.done`, ...at, [field]: text },
      { type: "response.content_part.done", ...at, part },
    ];
  });
  return [{ ...start, item: { ...item, status: "in_progress", content: [] } }, ...parts, done];
}

const frame = (event: Event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

function streamOf(response: Response): MockReply {
  const empty = { ...response, status: "in_progress", output: [], usage: null };
  const events: Event[] = [
    { type: "response.created", response: empty },
    { type: "response.in_progress", response: empty },
    ...response.output.flatMap(eventsOfItem),
    { type: `response.${response.status}`, response },
  ];
  return {
    status: 200,
    contentType: "text/event-stream",
    chunks: events.map((event, sequence_number) => frame({ ...event, sequence_number })),
    filler: frame({ type: "response.output_text.delta", output_index: 0, delta: "more " }),
  };
}

const error = (status: number, type: string, code: string) => ({
  status,
  body: { error: { message: "A made-up error text.", type, param: null, code } },
});

export const openai: MockFormat = {
  name: "openai",
  matches: ({ path }) => /^\/v1\/responses(\?|$)/.test(path),
  answer: (request, answer) => {
    const asked = askedOf(request.body);
    const response = responseOf(asked, answer);
    if (asked.stream) return streamOf(response);
    return { status: 200, contentType: "application/json", chunks: [JSON.stringify(response)] };
  },
  errors: {
    E1: error(401, "invalid_request_error", "invalid_api_key"),
    E2: error(404, "invalid_request_error", "model_not_found"),
    E3: error(429, "insufficient_quota", "insufficient_quota"),
    E6: error(503, "server_error", "server_error"),
    E7: error(429, "rate_limit_exceeded", "rate_limit_exceeded"),
    E14: error(400, "invalid_request_error", "context_length_exceeded"),
  },
};
