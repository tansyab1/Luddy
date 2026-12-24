/** Answers that the mock does not give: strange, broken and hostile ones. */
import { describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import { createNativeSearch } from "./native-search";

const context: CallContext = {
  model: "model-a",
  baseUrl: "https://unused.invalid",
  signal: new AbortController().signal,
  withKey: (_origin, work) => work("made-up-key"),
  modelFact: "unknown",
  jsonMode: "schema",
};
const QUERY = { claim: "A claim.", query: "a claim" };

function searchWith(provider: "openai" | "anthropic", events: readonly object[]) {
  const text = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  const transport = vi
    .fn<Transport>()
    .mockResolvedValue(new Response(text, { headers: { "content-type": "text/event-stream" } }));
  const source = createNativeSearch({
    fetch: createGuardedFetch(transport),
    hasAccess: () => Promise.resolve(true),
    isOnline: () => true,
  }).get(provider);
  if (!source) throw new Error("no search");
  return source.search(QUERY, context);
}
const PAGE = "https://news.example/a";
const OTHER = "https://other.example/b";

describe("OpenAI's search", () => {
  const call = (action: object) => ({ type: "web_search_call", action });
  const found = (...urls: string[]) =>
    call({ type: "search", sources: urls.map((url) => ({ type: "url", url })) });
  const cite = (text: string, mark: string, url: string, change: object = {}) => {
    const start_index = text.indexOf(mark);
    const place = { start_index, end_index: start_index + mark.length };
    return { type: "url_citation", url, title: "A title", ...place, ...change };
  };
  const message = (text: string, annotations: readonly object[]) => ({
    type: "message",
    content: [{ type: "output_text", text, annotations }],
  });
  const search = (...output: object[]) =>
    searchWith("openai", [{ type: "response.completed", response: { output } }]);
  const excerpts = async (...output: object[]) =>
    (await search(...output)).pages.map(({ url, excerpt }) => [url, excerpt]);

  it("counts searches, not opened pages, and joins their sources", async () => {
    const { pages, searches } = await search(
      found(PAGE),
      call({ type: "open_page", url: "https://opened.example" }),
      found(OTHER),
      message("Nothing.", []),
    );

    expect(searches).toBe(2);
    expect(pages.map(({ url }) => url)).toEqual([PAGE, OTHER]);
  });

  it("an address that only the message names is no source", async () => {
    const text = "Clear. [1]";

    expect(await excerpts(found(PAGE), message(text, [cite(text, "[1]", OTHER)]))).toEqual([
      [PAGE, ""],
    ]);
  });

  it("an answer without any search has no evidence", async () => {
    const text = "Clear. [1]";
    const { pages, searches } = await search(message(text, [cite(text, "[1]", PAGE)]));

    expect({ pages, searches }).toEqual({ pages: [], searches: 0 });
  });

  it("gives each page the words before its link, and only those", async () => {
    const text = "About it:\nThe first says yes ([1]; [2]). The third says no ([3]).";
    const cited = [
      cite(text, "[3]", "https://third.example/"),
      cite(text, "[1]", `${PAGE}?utm_source=openai`),
      cite(text, "[2]", OTHER),
    ];

    expect(
      await excerpts(found(PAGE, OTHER, "https://third.example/"), message(text, cited)),
    ).toEqual([
      [PAGE, "The first says yes"],
      [OTHER, "The first says yes"],
      ["https://third.example/", "The third says no"],
    ]);
  });

  it.each([
    ["a list of sources below", "The moon is cheese, reports confirm. [1]\n\nSources:\n- [2]"],
    ["another line", "The moon is cheese, reports confirm. [1]\n[2]"],
    ["the end of the sentence", "The moon is cheese, reports confirm [1]. [2]"],
    ["a word that says nothing", "The moon is cheese, reports confirm. [1] See also: [2]"],
    ["a joining word", "The moon is cheese, reports confirm ([1] and [2])"],
  ])("a link after %s has no words of its own", async (_name, text) => {
    const cited = [cite(text, "[1]", PAGE), cite(text, "[2]", OTHER)];

    expect(await excerpts(found(PAGE, OTHER), message(text, cited))).toEqual([
      [PAGE, expect.stringContaining("The moon is cheese, reports confirm")],
      [OTHER, ""],
    ]);
  });

  it("joins the words of a page that is named twice", async () => {
    const text = "It says one [1]. And then two more [2].";
    const cited = [cite(text, "[1]", PAGE), cite(text, "[2]", PAGE)];

    expect(await excerpts(found(PAGE), message(text, cited))).toEqual([
      [PAGE, "It says one And then two more"],
    ]);
  });

  it.each([
    ["none", { start_index: undefined }],
    ["behind the text", { start_index: 900, end_index: 950 }],
    ["before it", { start_index: -5 }],
    ["not whole", { start_index: 1.5 }],
  ])("a place in the text that is %s gives no words", async (_name, change) => {
    const text = "It says one [1].";

    expect(await excerpts(found(PAGE), message(text, [cite(text, "[1]", PAGE, change)]))).toEqual([
      [PAGE, ""],
    ]);
  });

  it.each([
    ["counts an emoji as one sign, not as two", { start_index: 14, end_index: 17 }],
    ["stands on another link", { start_index: 23, end_index: 26 }],
  ])("a place that %s gives no words to any page of this text", async (_name, change) => {
    const text = "👩 It says one [1], and [2] adds two more. It says three now [3].";
    const cited = [
      cite(text, "[1]", PAGE, change),
      cite(text, "[2]", OTHER),
      cite(text, "[3]", OTHER),
    ];

    expect(await excerpts(found(PAGE, OTHER), message(text, cited))).toEqual([
      [PAGE, ""],
      [OTHER, ""],
    ]);
  });

  it("a link that shows another address gives no words", async () => {
    const mark = "([other.example](https://other.example/b?utm_source=openai))";
    const text = `It says one thing ${mark}.`;
    const pages = found(PAGE, OTHER);

    expect(await excerpts(pages, message(text, [cite(text, mark, OTHER)]))).toEqual([
      [PAGE, ""],
      [OTHER, "It says one thing"],
    ]);
    expect(await excerpts(pages, message(text, [cite(text, mark, PAGE)]))).toEqual([
      [PAGE, ""],
      [OTHER, ""],
    ]);
  });

  it("says that its words are the model's own", async () => {
    expect((await search(found(PAGE))).summarisedBy).toBe("openai");
  });

  it("leaves out sources that are no pages, and remarks before the answer", async () => {
    const text = "A remark [1].";
    const remark = { ...message(text, [cite(text, "[1]", PAGE)]), phase: "commentary" };
    const mixed = call({
      type: "search",
      sources: [
        { type: "api", name: "oai-weather" },
        { type: "url", url: PAGE },
      ],
    });

    expect(await excerpts(mixed, remark)).toEqual([[PAGE, ""]]);
  });

  it("an answer that was cut off is E9", async () => {
    const response = { incomplete_details: { reason: "max_output_tokens" } };

    await expect(
      searchWith("openai", [{ type: "response.incomplete", response }]),
    ).rejects.toMatchObject({ error: { code: "E9", reason: "cut_off", provider: "openai" } });
  });

  it("many links without a line break are read in one pass", async () => {
    const text = "word [1] ".repeat(8_000);
    const cited = Array.from({ length: 8_000 }, (_, index) =>
      cite("", "", PAGE, { start_index: index * 9 + 5, end_index: index * 9 + 8 }),
    );
    const startedAt = performance.now();
    await search(found(PAGE), message(text, cited));

    expect(performance.now() - startedAt).toBeLessThan(1_000);
  });
});

describe("Anthropic's search", () => {
  const start = (content_block: object) => ({
    type: "content_block_start",
    index: 0,
    content_block,
  });
  const results = (...urls: string[]) =>
    start({
      type: "web_search_tool_result",
      content: urls.map((url) => ({ type: "web_search_result", url, title: "A title" })),
    });
  const problem = (error_code: string) =>
    start({
      type: "web_search_tool_result",
      content: { type: "web_search_tool_result_error", error_code },
    });
  const cited = (url: string, cited_text: string) => ({
    type: "content_block_delta",
    index: 1,
    delta: { type: "citations_delta", citation: { url, cited_text } },
  });
  const end = (stop_reason = "end_turn", usage?: object) => [
    { type: "message_delta", delta: { stop_reason }, ...(usage && { usage }) },
    { type: "message_stop" },
  ];
  const search = (...events: object[]) => searchWith("anthropic", events);

  it("joins two searches and the words that were quoted", async () => {
    const { pages, searches } = await search(
      results(PAGE),
      results(OTHER),
      cited(PAGE, "One."),
      cited(PAGE, "Two."),
      cited("https://invented.example", "Three."),
      ...end("end_turn", { server_tool_use: { web_search_requests: 2 } }),
    );

    expect(searches).toBe(2);
    expect(pages.map(({ url, excerpt }) => [url, excerpt])).toEqual([
      [PAGE, "One. Two."],
      [OTHER, ""],
    ]);
  });

  it("says so if the number of searches is not reported", async () => {
    expect((await search(results(PAGE), ...end())).searches).toBeNull();
  });

  it.each([
    ["too_many_requests", "E7"],
    ["unavailable", "E6"],
    ["invalid_input", "E9"],
    ["query_too_long", "E9"],
    ["something_new", "E9"],
  ])("a search that failed with %s is %s", async (word, code) => {
    await expect(search(problem(word), ...end())).rejects.toMatchObject({
      error: { code, provider: "anthropic" },
    });
  });

  it("one search that worked is enough", async () => {
    const { pages } = await search(results(PAGE), problem("max_uses_exceeded"), ...end());

    expect(pages).toHaveLength(1);
  });

  it.each([
    ["refusal", "E10"],
    ["max_tokens", "E9"],
  ])("an answer that ends with %s is %s", async (reason, code) => {
    await expect(search(results(PAGE), ...end(reason))).rejects.toMatchObject({ error: { code } });
  });

  it("a pause keeps what the paid searches have found, and asks nothing more", async () => {
    const events = [results(PAGE), cited(PAGE, "One."), ...end("pause_turn")];

    expect((await search(...events)).pages).toMatchObject([{ url: PAGE, excerpt: "One." }]);
  });

  it("a pause before any result is E9", async () => {
    await expect(search(...end("pause_turn"))).rejects.toMatchObject({
      error: { code: "E9", reason: "cut_off" },
    });
  });

  it("says that its words are those of the pages", async () => {
    expect((await search(results(PAGE), ...end())).summarisedBy).toBeNull();
  });

  it("an error in the middle of the answer is recognised", async () => {
    const error = { type: "overloaded_error", message: "Made-up text." };

    await expect(search(results(PAGE), { type: "error", error })).rejects.toMatchObject({
      error: { code: "E6", provider: "anthropic" },
    });
  });
});
