/** Tavily: a search with basic depth, and the use of the key. */
import type { MockFormat, MockReply } from "../format";

const json = (body: object): MockReply => ({
  status: 200,
  contentType: "application/json",
  chunks: [JSON.stringify(body)],
});
const error = (status: number) => ({
  status,
  body: { detail: { error: "A made-up error text." } },
});

export const tavily: MockFormat = {
  name: "tavily",
  matches: ({ path }) => /^\/(search|usage)$/.test(path),
  answer: ({ path, body }, { content, sources }) =>
    path === "/usage"
      ? json({ key: { usage: 1, limit: 1000 }, account: { current_plan: "A made-up plan" } })
      : json({
          query: (body as { query?: string } | null)?.query ?? "",
          // Only the test of an answer that is too large looks at it.
          answer: typeof content === "string" ? content : null,
          results: sources.map(({ url, title, text = "A made-up sentence.", date }) => ({
            ...{ title, url, content: text, score: 0.9, raw_content: null },
            ...(date && { published_date: new Date(date).toUTCString() }),
          })),
          response_time: 0.5,
        }),
  errors: { E1: error(401), E3: error(432), E6: error(500), E7: error(429) },
};
