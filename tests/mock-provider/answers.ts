/** What the made-up model says to each kind of request that Luddy sends. All of it is invented. */
import type { MockRequest } from "./format";

export const DRAFTS = {
  insight:
    "Fewer handovers explain it well. In small teams the person who hears the problem often also fixes it, so nothing waits in a queue.",
  question:
    "Did the larger teams in your survey release less often because of their size, or because of how many approvals each change needed?",
  counterpoint:
    "Releasing twice as often is not always better. A larger team may ship fewer, bigger changes and still help its users just as much. [your own example]",
};

const ANSWERS: Readonly<Record<string, unknown>> = {
  connection_test: { ok: true },
  drafts: DRAFTS,
  draft: { text: "Fewer handovers explain it: whoever hears the problem also fixes it." },
};

/** The name of the answer format, which tells Luddy's requests to OpenAI apart. */
export function requestName({ body }: Readonly<{ body: unknown }>): string {
  const { text } = body as { text?: { format?: { name?: string } } };
  return text?.format?.name ?? "unknown";
}

/** For the `content` of a scenario: the right answer to the connection test, to drafts and so on. */
export const madeUpAnswer = (request: MockRequest): unknown =>
  ANSWERS[requestName(request)] ?? "No answer is prepared for this request.";
