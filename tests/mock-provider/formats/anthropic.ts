/** Anthropic Messages: streaming, structured output and `web_search_20250305`. */
import type { MockAnswer, MockFormat, MockReply } from "../format";
import { frame, partsOf, textOf } from "../text";

type Event = Readonly<{ type: string } & Record<string, unknown>>;

const STOP_REASONS = {
  complete: "end_turn",
  "cut-off": "max_tokens",
  refusal: "refusal",
} as const satisfies Record<MockAnswer["end"], string>;

const delta = (text: string): Event => ({
  type: "content_block_delta",
  index: 1,
  delta: { type: "text_delta", text },
});

/** Anthropic writes the age of a page as "April 30, 2025". */
const ageOf = (date?: string) =>
  date &&
  new Date(date).toLocaleDateString("en-US", {
    ...{ year: "numeric", month: "long", day: "numeric" },
    timeZone: "UTC",
  });

/** The search, its results, and one text block with a citation for each page. */
function searchEventsOf(sources: MockAnswer["sources"]): Event[] {
  const found = sources.filter(({ isOnlyCited = false }) => !isOnlyCited);
  const results = found.map(({ url, title, date }) => ({
    ...{ type: "web_search_result", url, title, encrypted_content: "x" },
    page_age: ageOf(date) ?? null,
  }));
  const block = (index: number, content_block: object, deltas: readonly object[] = []): Event[] => [
    { type: "content_block_start", index, content_block },
    ...deltas.map((one) => ({ type: "content_block_delta", index, delta: one })),
    { type: "content_block_stop", index },
  ];
  const id = "srvtoolu_mock";
  return [
    ...block(2, { type: "server_tool_use", id, name: "web_search", input: {} }, [
      { type: "input_json_delta", partial_json: '{"query":"a made-up query"}' },
    ]),
    ...block(3, { type: "web_search_tool_result", tool_use_id: id, content: results }),
    ...sources.flatMap(({ url, title, text = "A made-up sentence." }, index) =>
      block(4 + index, { type: "text", text: "", citations: [] }, [
        { type: "text_delta", text: "The page says so." },
        {
          type: "citations_delta",
          citation: {
            ...{ type: "web_search_result_location", url, title, encrypted_index: "x" },
            cited_text: text,
          },
        },
      ]),
    ),
  ];
}

type Asked = Readonly<{ model?: string; tools?: readonly { type?: string }[] }> | null;

/** The model thinks first, as current models do, and then writes its answer. */
function eventsOf(asked: Asked, answer: MockAnswer): Event[] {
  const model = asked?.model ?? "mock-model";
  const isSearch = asked?.tools?.some(({ type }) => type?.startsWith("web_search")) ?? false;
  const message = { id: "msg_mock", type: "message", role: "assistant", model, content: [] };
  return [
    { type: "message_start", message: { ...message, stop_reason: null } },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
    { type: "ping" },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "x" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    ...partsOf(textOf(answer)).map(delta),
    { type: "content_block_stop", index: 1 },
    ...(isSearch ? searchEventsOf(answer.sources) : []),
    {
      type: "message_delta",
      delta: { stop_reason: STOP_REASONS[answer.end], stop_sequence: null },
      usage: {
        output_tokens: 20,
        ...(isSearch && { server_tool_use: { web_search_requests: 1 } }),
      },
    },
    { type: "message_stop" },
  ];
}

const frameOf = (event: Event) => frame(event, event.type);

function streamOf(events: readonly Event[]): MockReply {
  return {
    status: 200,
    contentType: "text/event-stream",
    chunks: events.map(frameOf),
    filler: frameOf(delta("more ")),
  };
}

const error = (status: number, type: string, message = "A made-up error text.") => ({
  status,
  body: { type: "error", error: { type, message }, request_id: "req_mock" },
});

export const anthropic: MockFormat = {
  name: "anthropic",
  matches: ({ path }) => /\/v1\/messages$/.test(path),
  answer: ({ body }, answer) => streamOf(eventsOf(body as Asked, answer)),
  errors: {
    E1: error(401, "authentication_error"),
    E2: error(404, "not_found_error"),
    E3: error(402, "billing_error"),
    E6: error(529, "overloaded_error"),
    E7: error(429, "rate_limit_error"),
    E8: error(
      401,
      "authentication_error",
      "CORS requests are not allowed for this Organization. This is a made-up error text.",
    ),
    E14: error(
      400,
      "invalid_request_error",
      "prompt is too long: made-up tokens > made-up maximum",
    ),
  },
};
