/** A search service that does not exist. It shows that a service is only an adapter (AC-030e). */
import type { MockFormat } from "../format";

const error = (status: number) => ({ status, body: { error: "A made-up error text." } });

export const secondSearch: MockFormat = {
  name: "second-search",
  matches: ({ path }) => /^\/(find|key)$/.test(path),
  answer: (_request, { content, sources }) => ({
    status: 200,
    contentType: "application/json",
    chunks: [
      JSON.stringify({
        about: content,
        hits: sources.map(({ url, title, text = "" }) => ({ link: url, name: title, words: text })),
      }),
    ],
  }),
  errors: { E1: error(401), E6: error(503), E7: error(429) },
};
