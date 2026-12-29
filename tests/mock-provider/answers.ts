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

/** The two claims have searches of their own, so a test can tell them apart. */
export const ANALYSIS = {
  summary:
    "The post says that small teams release more often than large ones. It gives the number of handovers as the reason.",
  opinions: ["Handovers are the real problem."],
  claims: [
    {
      text: "Small teams release twice as often as large ones.",
      query: "release frequency small teams compared with large teams",
    },
    {
      text: "A survey of 300 teams was made in 2025.",
      query: "survey 2025 300 software teams release frequency",
    },
  ],
};
/** Right for every claim whose search found a page. */
export const COMPARISON = {
  status: "supported",
  reason: "The first page reports the same number.",
  source_ids: ["s1"],
};

const ANSWERS: Readonly<Record<string, object>> = {
  connection_test: { ok: true },
  drafts: DRAFTS,
  analysis: ANALYSIS,
  comparison: COMPARISON,
  draft: { text: "Fewer handovers explain it: whoever hears the problem also fixes it." },
};

type Schema = Readonly<{ required?: readonly string[] }>;
/** The places where the providers are told the shape of an answer. */
type Body = Readonly<{
  text?: { format?: { schema?: Schema } };
  output_config?: { format?: { schema?: Schema } };
  response_format?: { schema?: Schema; json_schema?: { schema?: Schema } };
  format?: Schema;
  messages?: readonly { content?: string }[];
}>;

/** A model without a field for it finds the shape in the last line of its instructions. */
function shapeInText({ messages }: Body): Schema | undefined {
  try {
    return JSON.parse(messages?.[0]?.content?.split("\n").at(-1) ?? "") as Schema;
  } catch {
    return undefined;
  }
}

const shapeOf = (body: Body): Schema | undefined =>
  body.text?.format?.schema ??
  body.output_config?.format?.schema ??
  body.response_format?.schema ??
  body.response_format?.json_schema?.schema ??
  body.format ??
  shapeInText(body);

/** Which of Luddy's requests this is. Not every provider gets its name, but each gets its shape. */
export function requestName({ body }: Readonly<{ body: unknown }>): string {
  const fields = shapeOf(body ?? {})?.required ?? [];
  const found = Object.entries(ANSWERS).find(
    ([, answer]) => Object.keys(answer).sort().join() === [...fields].sort().join(),
  );
  return found?.[0] ?? "unknown";
}

/** For the `content` of a scenario: the right answer to the connection test, to drafts and so on. */
export const madeUpAnswer = (request: MockRequest): unknown =>
  ANSWERS[requestName(request)] ?? "No answer is prepared for this request.";
