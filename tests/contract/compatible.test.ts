import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import { compatible } from "@/features/providers/infrastructure/compatible";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import { asKoboldCpp, asOllama } from "../mock-provider/formats/compatible";
import { type MockProvider, startMockProvider } from "../mock-provider/server";
import { describeProvider, KEY, PRIVATE_TEXT, REQUEST } from "./suite";

const ORIGIN = "https://made-up-endpoint.invalid";

describeProvider({
  provider: "compatible",
  create: compatible,
  origin: ORIGIN,
  errors: ["E1", "E2", "E3", "E6", "E7", "E14"],
  context: { baseUrl: `${ORIGIN}/v1` },
  checkBody: (body) => {
    expect(body).toMatchObject({
      stream: true,
      max_tokens: 2048,
      response_format: {
        type: "json_schema",
        json_schema: { strict: true, schema: { type: "object" } },
      },
    });
    // The smallest set of fields, because every other one is unknown to some server.
    expect(Object.keys(body).sort()).toEqual([
      "max_tokens",
      "messages",
      "model",
      "response_format",
      "stream",
    ]);
  },
});

const adapterWith = (transport: Transport) =>
  compatible({
    fetch: createGuardedFetch(transport),
    hasAccess: () => Promise.resolve(true),
    isOnline: () => true,
  });
const contextWith = (change: Partial<CallContext> = {}): CallContext => ({
  model: "made-up-model",
  baseUrl: `${ORIGIN}/v1`,
  signal: new AbortController().signal,
  withKey: (_origin, work) => work(KEY),
  modelFact: "unknown",
  jsonMode: "schema",
  ...change,
});

/** Written as in OpenAI's reference of chat completions, which such servers copy. */
describe("compatible: requests and events", () => {
  const transport = vi.fn<Transport>();
  const DONE = "data: [DONE]\n\n";
  const chunk = (delta: object, finish_reason: string | null = null) => ({
    choices: [{ index: 0, delta, finish_reason }],
  });
  const answerWith = (events: object[], change?: Partial<CallContext>, end = DONE) => {
    const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
    transport.mockResolvedValue(new Response(body + end));
    return adapterWith(transport).generate(REQUEST, contextWith(change));
  };
  const FINE = [chunk({ content: "fine" }), chunk({}, "stop")];
  const lastCall = () => {
    const [url, init] = transport.mock.lastCall ?? ["", {}];
    const headers = Object.fromEntries(init.headers as Headers) as Record<string, string>;
    return { url, headers, body: JSON.parse(init.body as string) as Record<string, unknown> };
  };

  beforeEach(() => transport.mockReset());

  it.each([
    ["https://a.invalid", "https://a.invalid/chat/completions"],
    ["https://a.invalid/v1", "https://a.invalid/v1/chat/completions"],
    ["https://a.invalid/v1/", "https://a.invalid/v1/chat/completions"],
    ["https://a.invalid/v1?version=1", "https://a.invalid/v1/chat/completions?version=1"],
  ])("the address %s", async (baseUrl, url) => {
    await answerWith(FINE, { baseUrl });

    expect(lastCall().url).toBe(url);
  });

  it("sends the key only if there is one", async () => {
    await answerWith(FINE);
    expect(lastCall().headers).toEqual({
      authorization: `Bearer ${KEY}`,
      "content-type": "application/json",
    });
    await answerWith(FINE, { withKey: (_origin, work) => work("") });

    expect(lastCall().headers).toEqual({ "content-type": "application/json" });
  });

  it.each([
    ["object", { type: "json_object" }],
    ["prompt", undefined],
    // Not tested yet: every server can take this one.
    [null, undefined],
  ] as const)("the way to ask for JSON that the test found: %s", async (jsonMode, format) => {
    await answerWith(FINE, { jsonMode });

    const { body } = lastCall();
    expect(body.response_format).toEqual(format);
    const [system, user] = body.messages as { role: string; content: string }[];
    expect(system?.content).toContain(REQUEST.instructions);
    expect(system?.content).toContain(JSON.stringify(REQUEST.answer.schema));
    expect(user).toEqual({ role: "user", content: PRIVATE_TEXT });
  });

  it("without a schema the answer may stand in a code block", async () => {
    const events = [chunk({ content: "```json\n{}\n" }), chunk({ content: "```" }, "stop")];

    expect((await answerWith(events, { jsonMode: "prompt" })).text).toBe("{}");
    expect((await answerWith(events)).text).toContain("```");
  });

  it("other fields and events are skipped, and the last sign is not needed", async () => {
    const events = [
      { choices: [] },
      chunk({ role: "assistant", content: null }),
      chunk({ reasoning_content: "a thought" }),
      chunk({ content: "the " }),
      chunk({ content: "answer" }, "stop"),
    ];

    expect((await answerWith(events, {}, "")).text).toBe("the answer");
  });

  it.each(["constructor", "__proto__", "toString"])(
    "names the reason in Luddy's own words if the model ended with %s",
    async (word) => {
      await expect(answerWith([chunk({ content: "{}" }, word)])).rejects.toMatchObject({
        error: { code: "E9", reason: "cut_off", provider: "compatible" },
      });
    },
  );

  it.each([
    ["cut off", [chunk({ content: "{}" }, "length")], "E9"],
    ["filtered", [chunk({ content: "{}" }, "content_filter")], "E10"],
    ["a refusal", [chunk({ refusal: "made up" }), chunk({}, "stop")], "E10"],
    ["a call of a tool", [chunk({}, "tool_calls")], "E9"],
    ["empty", [chunk({}, "stop")], "E9"],
    ["not ended", [chunk({ content: "{}" })], "E9"],
    ["of another shape", [{ made: "up" }], "E9"],
    ["an error", [{ error: { code: "context_length_exceeded" } }], "E14"],
    ["an error without a word", [{ error: "made up" }], "E9"],
    ["ended with a name that objects have", [chunk({ content: "{}" }, "constructor")], "E9"],
    ["ended with another such name", [chunk({ content: "{}" }, "__proto__")], "E9"],
  ])("an answer that is %s", async (_name, events, code) => {
    await expect(answerWith(events)).rejects.toMatchObject({
      error: { code, provider: "compatible" },
    });
  });
});

/** RS-01: an address on this computer can be Ollama, whose cloud models this way would hide. */
describe("compatible: is it Ollama?", () => {
  let mock: MockProvider;
  const direct: Transport = (url, init) => fetch(url, init);
  const generate = (transport = direct, change: Partial<CallContext> = {}) =>
    adapterWith(transport).generate(
      REQUEST,
      contextWith({ baseUrl: `${mock.httpOrigin}/v1`, ...change }),
    );
  const paths = () => mock.requests().map(({ method, path }) => `${method} ${path}`);
  const isOllama = { error: { code: "E9", reason: "is_ollama", provider: "compatible" } };

  beforeAll(async () => {
    mock = await startMockProvider();
  });
  afterAll(() => mock.stop());
  beforeEach(() => {
    mock.clear();
    mock.use({ kind: "success", content: { text: "fine" } });
    mock.imitate(undefined);
  });

  it("Ollama is refused before any text or key is used", async () => {
    mock.imitate(asOllama);
    const withKey = vi.fn();

    await expect(generate(direct, { withKey })).rejects.toMatchObject(isOllama);
    expect(paths()).toEqual(["GET /", "GET /api/tags"]);
    expect(withKey).not.toHaveBeenCalled();
    expect(JSON.stringify(mock.requests())).not.toMatch(/hidden|made-up private/);
  });

  it("and the connection test too", async () => {
    mock.imitate(asOllama);
    const context = contextWith({ baseUrl: mock.httpOrigin });

    await expect(adapterWith(direct).test(context)).rejects.toMatchObject(isOllama);
    expect(paths()).not.toContain("POST /chat/completions");
  });

  it("KoboldCpp, which copies Ollama's paths, is allowed, and its version is not asked", async () => {
    mock.imitate(asKoboldCpp);

    expect((await generate()).text).toBe('{"text":"fine"}');
    expect(paths()).toEqual(["GET /", "POST /v1/chat/completions"]);
  });

  const ROOT = "Ollama is running";
  const MODELS = '{"models":[]}';
  const FINE = `data: ${JSON.stringify({
    choices: [{ delta: { content: "fine" }, finish_reason: "stop" }],
  })}\n\n`;
  const serverWith =
    (root: () => Promise<Response>, tags: () => Promise<Response>): Transport =>
    (url, { signal }) => {
      if (signal?.aborted) return Promise.reject(new Error("made up"));
      const { pathname } = new URL(url);
      if (pathname === "/") return root();
      return pathname === "/api/tags" ? tags() : Promise.resolve(new Response(FINE));
    };
  const says =
    (text: string, status = 200) =>
    () =>
      Promise.resolve(new Response(text, { status }));
  const breaks = () => Promise.reject(new TypeError("made up"));

  it.each([
    ["both signs", says(ROOT), says(MODELS)],
    ["space around the text", says(`\n${ROOT} \n`), says('{"models":[{"name":"x"}]}')],
  ])("refused with %s", async (_name, root, tags) => {
    await expect(generate(serverWith(root, tags))).rejects.toMatchObject(isOllama);
  });

  it.each([
    ["another text", says(`${ROOT}!`), says(MODELS)],
    ["the text in an error", says(ROOT, 404), says(MODELS)],
    ["no answer at the root", breaks, says(MODELS)],
    ["no list", says(ROOT), says("{}")],
    ["a list that is no list", says(ROOT), says('{"models":{}}')],
    ["a list that is no JSON", says(ROOT), says("made up")],
    ["the list in an error", says(ROOT), says(MODELS, 500)],
    ["no answer for the list", says(ROOT), breaks],
  ])("allowed with %s", async (_name, root, tags) => {
    expect((await generate(serverWith(root, tags))).text).toBe("fine");
  });

  it("allowed if an answer takes longer than two seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    const work = generate(serverWith(says(ROOT), says(MODELS)));

    expect((await work).text).toBe("fine");
    expect(timeout.mock.calls).toEqual([[2000]]);
    timeout.mockRestore();
  });

  it("cancelling during the question ends the job, and nothing is sent", async () => {
    const controller = new AbortController();
    const transport = vi.fn<Transport>(() => {
      controller.abort();
      return Promise.reject(new Error("made up"));
    });

    await expect(generate(transport, { signal: controller.signal })).rejects.toMatchObject({
      reason: "aborted",
    });
    expect(transport).toHaveBeenCalledOnce();
  });

  it("a server on the internet is never asked", async () => {
    const transport = vi.fn<Transport>(serverWith(says(ROOT), says(MODELS)));
    await generate(transport, { baseUrl: `${ORIGIN}/v1` });

    expect(transport.mock.calls.map(([url]) => url)).toEqual([`${ORIGIN}/v1/chat/completions`]);
  });
});
