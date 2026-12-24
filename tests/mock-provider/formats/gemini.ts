/** Gemini Interactions: streaming and structured output. */
import type { MockAnswer, MockFormat, MockReply } from "../format";
import { frame, partsOf, textOf } from "../text";

type Event = Readonly<{ event_type: string } & Record<string, unknown>>;

const delta = (text: string): Event => ({
  event_type: "step.delta",
  index: 1,
  delta: { type: "text", text },
});

const lastEvent = (interaction: object, end: MockAnswer["end"]): Event =>
  end === "refusal"
    ? { event_type: "error", error: { code: "safety", message: "A made-up error text." } }
    : {
        event_type: "interaction.completed",
        interaction: { ...interaction, status: end === "cut-off" ? "incomplete" : "completed" },
      };

/** The model thinks in one step and answers in the next. */
function eventsOf(model: string, answer: MockAnswer): Event[] {
  const interaction = { id: "v1_mock", object: "interaction", model };
  return [
    {
      event_type: "interaction.created",
      interaction: { ...interaction, status: "in_progress" },
    },
    { event_type: "step.start", index: 0, step: { type: "thought" } },
    {
      event_type: "step.delta",
      index: 0,
      delta: { type: "thought_signature", signature: "made-up" },
    },
    { event_type: "step.stop", index: 0 },
    { event_type: "step.start", index: 1, step: { type: "model_output" } },
    ...partsOf(textOf(answer)).map(delta),
    { event_type: "step.stop", index: 1 },
    lastEvent(interaction, answer.end),
  ];
}

const frameOf = (event: Event) => frame(event, event.event_type);

function streamOf(events: readonly Event[]): MockReply {
  return {
    status: 200,
    contentType: "text/event-stream",
    chunks: [...events.map(frameOf), "event: done\ndata: [DONE]\n\n"],
    filler: frameOf(delta("more ")),
  };
}

const error = (status: number, code: string, message = "A made-up error text.") => ({
  status,
  body: { error: { code, message } },
});

export const gemini: MockFormat = {
  name: "gemini",
  matches: ({ path }) => /\/v1beta\/interactions$/.test(path),
  answer: ({ body }, answer) =>
    streamOf(eventsOf((body as { model?: string } | null)?.model ?? "mock-model", answer)),
  errors: {
    E1: error(401, "authentication"),
    E2: error(404, "model_not_found"),
    E3: error(402, "payment_required"),
    E6: error(503, "service_unavailable"),
    E7: error(429, "rate_limit_exceeded"),
    E10: error(400, "prohibited_content"),
    E14: error(400, "invalid_request", "The made-up input token count exceeds the maximum."),
  },
};
