import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROVIDER_RESPONSE_MAX_BYTES } from "@/shared/config/limits";
import { type Scenario, startMockProvider } from "./server";

type MockProvider = Awaited<ReturnType<typeof startMockProvider>>;
type StreamEvent = { type: string } & Record<string, unknown>;

const BODY = { model: "a-model", input: "A made-up post.", store: false, stream: true };
const SEARCH = { tools: [{ type: "web_search" }] };

describe("mock provider", () => {
  let provider: MockProvider;
  beforeEach(async () => {
    provider = await startMockProvider();
  });
  afterEach(() => provider.stop());

  const ask = (body: object = BODY, init: RequestInit = {}) =>
    fetch(`${provider.httpOrigin}/v1/responses`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer made-up-key" },
      body: JSON.stringify(body),
      ...init,
    });
  const eventsOf = async (response: Response): Promise<StreamEvent[]> =>
    (await response.text())
      .split("\n\n")
      .filter(Boolean)
      .map((frame) => {
        const [name, data] = frame.split("\n");
        const event = JSON.parse(data?.replace("data: ", "") ?? "") as StreamEvent;
        expect(name).toBe(`event: ${event.type}`);
        return event;
      });
  const play = async (scenario: Scenario, body: object = BODY) => {
    provider.use(scenario);
    return eventsOf(await ask(body));
  };
  const textOf = (events: StreamEvent[]) =>
    events
      .filter(({ type }) => type === "response.output_text.delta")
      .map(({ delta }) => delta as string)
      .join("");

  describe("OpenAI Responses", () => {
    it("streams the answer in parts and ends it", async () => {
      const events = await play({ kind: "success", content: { drafts: ["one", "two"] } });

      expect(events[0]?.type).toBe("response.created");
      expect(events.filter(({ type }) => type.endsWith("text.delta")).length).toBeGreaterThan(1);
      expect(JSON.parse(textOf(events))).toEqual({ drafts: ["one", "two"] });
      expect(events.at(-1)).toMatchObject({
        type: "response.completed",
        response: { status: "completed", usage: { input_tokens: 10 } },
      });
      expect(events.map((event) => event.sequence_number)).toEqual(events.map((_, index) => index));
    });

    it("answers in one piece without streaming", async () => {
      provider.use({ kind: "success", content: "Hello" });

      const response = await ask({ ...BODY, stream: false });

      expect(response.headers.get("content-type")).toBe("application/json");
      expect(await response.json()).toMatchObject({
        object: "response",
        status: "completed",
        model: "a-model",
        output: [{ type: "message", content: [{ type: "output_text", text: "Hello" }] }],
      });
    });

    it("can answer from what was asked", async () => {
      const events = await play({
        kind: "success",
        content: (request: { body: unknown }) => (request.body as typeof BODY).input,
      });

      expect(textOf(events)).toBe("A made-up post.");
    });

    it("searches the web only when the request allows it", async () => {
      const sources = [{ url: "https://news.example.invalid/a", title: "A made-up page" }];

      const without = await play({ kind: "success", sources });
      const found = await play(
        { kind: "success", content: "Yes", sources },
        { ...BODY, ...SEARCH },
      );

      expect(JSON.stringify(without)).not.toContain("web_search_call");
      expect(found.at(-1)).toMatchObject({
        response: {
          output: [
            {
              type: "web_search_call",
              status: "completed",
              action: { type: "search", sources: [{ type: "url", url: sources[0]?.url }] },
            },
            {
              type: "message",
              content: [{ annotations: [{ type: "url_citation", ...sources[0] }] }],
            },
          ],
        },
      });
    });

    it("bad JSON: the answer ends well, but its text is not JSON", async () => {
      const events = await play({ kind: "bad-json" });

      expect(events.at(-1)?.type).toBe("response.completed");
      expect(() => JSON.parse(textOf(events)) as unknown).toThrow();
    });

    it("cut off: the model says that it reached its limit", async () => {
      const events = await play({ kind: "cut-off", content: { drafts: ["one", "two"] } });

      expect(events.at(-1)).toMatchObject({
        type: "response.incomplete",
        response: { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } },
      });
      expect(() => JSON.parse(textOf(events)) as unknown).toThrow();
    });

    it("refusal: the model declines in its own field", async () => {
      const events = await play({ kind: "refusal" });

      expect(textOf(events)).toBe("");
      expect(events.at(-1)).toMatchObject({
        type: "response.completed",
        response: { output: [{ content: [{ type: "refusal" }] }] },
      });
    });

    it.each([
      ["E1", 401, "invalid_api_key"],
      ["E2", 404, "model_not_found"],
      ["E3", 429, "insufficient_quota"],
      ["E6", 503, "server_error"],
      ["E7", 429, "rate_limit_exceeded"],
      ["E14", 400, "context_length_exceeded"],
    ])("error %s: status %i, code %s", async (code, status, reason) => {
      provider.use({ kind: "error", code } as Scenario);

      const response = await ask();

      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ error: { code: reason } });
    });
  });

  describe("scenarios of the connection", () => {
    it("slow: nothing arrives before the delay, not even the headers", async () => {
      provider.use({ kind: "slow", delayMs: 80, content: "Late" });
      const start = performance.now();

      const response = await ask();

      expect(performance.now() - start).toBeGreaterThanOrEqual(75);
      expect(textOf(await eventsOf(response))).toBe("Late");
    });

    it("never: no answer until the client gives up, and the closing is recorded", async () => {
      provider.use({ kind: "never" });
      const cancel = new AbortController();
      const answer = ask(BODY, { signal: cancel.signal });
      await vi.waitFor(() => expect(provider.requests()).toHaveLength(1));
      expect(provider.requests()[0]).toMatchObject({ end: "open", endedAt: null });

      const cancelledAt = Date.now();
      cancel.abort();

      await expect(answer).rejects.toThrow(/abort/i);
      await vi.waitFor(() => expect(provider.requests()[0]?.end).toBe("closed-by-client"));
      expect(provider.requests()[0]?.endedAt).toBeGreaterThanOrEqual(cancelledAt);
    });

    it("broken stream: the connection breaks in the middle of the answer", async () => {
      provider.use({ kind: "broken-stream", content: { drafts: ["one", "two"] } });

      const response = await ask();

      expect(response.status).toBe(200);
      await expect(response.text()).rejects.toThrow();
      expect(provider.requests()[0]?.end).toBe("broken");
    });

    it("endless: the answer goes on until the client closes it", async () => {
      provider.use({ kind: "endless" });
      const cancel = new AbortController();
      const response = await ask(BODY, { signal: cancel.signal });
      const reader = response.body!.getReader(); // A 200 answer to a POST always has a body.

      let received = 0;
      while (received < 5_000) received += (await reader.read()).value?.length ?? 0;
      expect(provider.requests()[0]?.end).toBe("open");
      cancel.abort();

      await vi.waitFor(() => expect(provider.requests()[0]?.end).toBe("closed-by-client"));
    });

    it("too large: the answer is complete and larger than Luddy accepts", async () => {
      provider.use({ kind: "too-large" });

      const body = await (await ask()).text();

      expect(body.length).toBeGreaterThan(PROVIDER_RESPONSE_MAX_BYTES);
      expect(body).toContain("response.completed");
    });

    it("redirect: points to another path, which records a visit", async () => {
      provider.use({ kind: "redirect" });

      const response = await ask(BODY, { redirect: "manual" });
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("/redirected");
      await fetch(new URL("/redirected", provider.httpOrigin));

      expect(provider.requests().map(({ path }) => path)).toEqual(["/v1/responses", "/redirected"]);
    });

    it("several scenarios answer in turn, and the last one stays", async () => {
      provider.use({ kind: "error", code: "E7" }, { kind: "success" });

      const statuses = [(await ask()).status, (await ask()).status, (await ask()).status];

      expect(statuses).toEqual([429, 200, 200]);
    });
  });

  describe("request log", () => {
    it("holds method, path, origin and body, and hides every secret", async () => {
      await fetch(`${provider.httpOrigin}/v1/responses?a=1`, {
        method: "POST",
        headers: {
          authorization: "Bearer made-up-key",
          "x-api-key": "made-up-key",
          "x-goog-api-key": "made-up-key",
          "x-other": "kept",
        },
        body: JSON.stringify(BODY),
      });

      const [entry] = provider.requests();
      expect(entry).toMatchObject({
        origin: provider.httpOrigin,
        method: "POST",
        path: "/v1/responses?a=1",
        format: "openai",
        body: BODY,
        end: "answered",
        headers: { authorization: "(hidden)", "x-api-key": "(hidden)", "x-other": "kept" },
      });
      expect(JSON.stringify(provider.requests())).not.toContain("made-up-key");
    });

    it("keeps a body that is not JSON as text", async () => {
      await ask(BODY, { body: "not JSON" });

      expect(provider.requests()[0]?.body).toBe("not JSON");
    });

    it("can be cleared, also while a request is open", async () => {
      provider.use({ kind: "never" });
      const cancel = new AbortController();
      const answer = ask(BODY, { signal: cancel.signal }).catch(() => "cancelled");
      await vi.waitFor(() => expect(provider.requests()).toHaveLength(1));

      provider.clear();
      cancel.abort();

      expect(await answer).toBe("cancelled");
      await ask({ ...BODY, stream: false }, { signal: AbortSignal.timeout(50) }).catch(() => null);
      expect(provider.requests()).toHaveLength(1);
    });

    it("records a request that no format knows, and answers 404", async () => {
      const response = await fetch(`${provider.httpOrigin}/unknown`);

      expect(response.status).toBe(404);
      expect(provider.requests()).toMatchObject([{ path: "/unknown", format: null, body: null }]);
    });
  });

  it("answers a search of Tavily with the pages, and the use of a key without them", async () => {
    const sources = [{ url: "https://news.example/a", title: "A page", date: "2025-03-11" }];
    provider.use({ kind: "success", sources });
    const search = await fetch(`${provider.httpOrigin}/search`, { method: "POST", body: "{}" });
    const usage = await fetch(`${provider.httpOrigin}/usage`);

    expect(await search.json()).toMatchObject({
      results: [{ title: "A page", published_date: "Tue, 11 Mar 2025 00:00:00 GMT" }],
    });
    expect(await usage.json()).not.toHaveProperty("results");
    expect(provider.requests().map(({ format }) => format)).toEqual(["tavily", "tavily"]);
  });
});
