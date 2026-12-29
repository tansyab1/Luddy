import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type MockProvider, startMockProvider } from "../../../tests/mock-provider/server";
import { PROVIDER_RESPONSE_MAX_BYTES } from "@/shared/config/limits";
import { createGuardedFetch, type GuardedRequest } from "./guarded-fetch";
import { NetworkFailure } from "./network-failure";

const KEY = "made-up-words-for-a-test-wxyz";
const guardedFetch = createGuardedFetch();

let provider: MockProvider;
let servers: readonly Server[] = [];
/** A server that answers as one test needs it. */
const serve = async (listener: RequestListener) => {
  const server = createServer(listener);
  servers = [...servers, server];
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const requestTo = (origin: string, change: Partial<GuardedRequest> = {}): GuardedRequest => ({
  url: `${origin}/v1/responses`,
  origin,
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
  body: "{}",
  signal: new AbortController().signal,
  ...change,
});
const failureOf = async (work: Promise<unknown>): Promise<NetworkFailure> => {
  const error: unknown = await work.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(NetworkFailure);
  return error as NetworkFailure;
};
const readAll = async (request: GuardedRequest) => (await guardedFetch(request)).text();

beforeEach(async () => {
  provider = await startMockProvider();
});
afterEach(async () => {
  await provider.stop();
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
  servers = [];
});

describe("a request", () => {
  it("arrives, and its answer can be read", async () => {
    const body = { model: "made-up", stream: true };
    const response = await guardedFetch(
      requestTo(provider.httpOrigin, { body: JSON.stringify(body) }),
    );

    expect(response.status).toBe(200);
    expect(response.contentType).toMatch(/^text\/event-stream/);
    expect(await response.text()).toContain("response.completed");
    expect(provider.requests()).toMatchObject([{ method: "POST", path: "/v1/responses", body }]);
  });

  it("gives an error status to the caller, who knows what it means", async () => {
    provider.use({ kind: "error", code: "E1" });

    expect(await guardedFetch(requestTo(provider.httpOrigin))).toMatchObject({ status: 401 });
  });

  it("asks Chrome for no redirect, no cookie, no referrer and no cache", async () => {
    const transport = vi.fn(() => Promise.resolve(new Response("made up")));
    const request = requestTo("https://api.openai.com");

    await createGuardedFetch(transport)(request);

    expect(transport).toHaveBeenCalledExactlyOnceWith("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: new Headers(request.headers),
      body: "{}",
      signal: request.signal,
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
  });

  it("can have no body", async () => {
    let method: string | undefined;
    const origin = await serve((request, response) => {
      ({ method } = request);
      response.end("made up");
    });
    const { url, headers, signal } = requestTo(origin);
    const request = { url, origin, method: "GET", headers, signal } as const;

    expect(await readAll(request)).toBe("made up");
    expect(method).toBe("GET");
  });

  it("an answer may have no body and no type", async () => {
    const origin = await serve((_, response) => response.writeHead(204).end());

    const response = await guardedFetch(requestTo(origin));

    expect(response).toMatchObject({ status: 204, contentType: "" });
    expect(await response.text()).toBe("");
  });
});

describe("nothing is sent", () => {
  const transport = vi.fn<typeof fetch>();
  const send = createGuardedFetch(transport);

  it.each([
    ["address_refused", { url: "http://provider.invalid/v1", origin: "http://provider.invalid" }],
    ["address_refused", { url: "https://www.linkedin.com/", origin: "https://www.linkedin.com" }],
    ["address_refused", { url: "not an address" }],
    ["origin_mismatch", { url: "https://elsewhere.invalid/v1/responses" }],
    ["origin_mismatch", { url: "https://api.openai.com:8443/v1/responses" }],
    ["origin_mismatch", { url: "http://localhost:11434/v1/responses" }],
    ["origin_mismatch", { origin: "https://api.openai.com/" }],
    ["origin_mismatch", { origin: "" }],
    ["invalid_request", { headers: { authorization: `${KEY}\nx-other: 1` } }],
    ["invalid_request", { headers: { authorization: `${KEY} ключ` } }],
  ])("%s: %j", async (reason, change) => {
    transport.mockReset();

    const failure = await failureOf(send(requestTo("https://api.openai.com", change)));

    expect(failure.reason).toBe(reason);
    expect(transport).not.toHaveBeenCalled();
  });
});

describe("a redirect is refused", () => {
  it("and the next address is never asked", async () => {
    provider.use({ kind: "redirect" });

    // `fetch` reports it like a connection that failed, and gives no other reason.
    expect(await failureOf(guardedFetch(requestTo(provider.httpOrigin)))).toMatchObject({
      reason: "connection_failed",
    });
    expect(provider.requests()).toHaveLength(1);
  });

  it.each([
    ["was not followed", new Response(null, { status: 302 })],
    ["was followed", Object.defineProperty(new Response("made up"), "redirected", { value: true })],
  ])("even if the transport %s", async (_name, response) => {
    const send = createGuardedFetch(() => Promise.resolve(response));

    expect(await failureOf(send(requestTo("https://api.openai.com")))).toMatchObject({
      reason: "redirect_refused",
    });
  });
});

describe("the size of an answer", () => {
  it("may be 2 MB", async () => {
    const origin = await serve((_, response) =>
      response.end("x".repeat(PROVIDER_RESPONSE_MAX_BYTES)),
    );

    expect((await readAll(requestTo(origin))).length).toBe(PROVIDER_RESPONSE_MAX_BYTES);
  });

  it("over 2 MB is refused at once if the server says so", async () => {
    let isClosed = false;
    const origin = await serve((_, response) => {
      response.on("close", () => (isClosed = true));
      response.writeHead(200, { "content-length": PROVIDER_RESPONSE_MAX_BYTES + 1 }).write("x");
    });

    expect(await failureOf(guardedFetch(requestTo(origin)))).toMatchObject({ reason: "too_large" });
    await vi.waitFor(() => expect(isClosed).toBe(true));
  });

  it("over 2 MB stops the reading, and the connection ends", async () => {
    provider.use({ kind: "too-large" });

    expect(await failureOf(readAll(requestTo(provider.httpOrigin)))).toMatchObject({
      reason: "too_large",
    });
  });

  it("an endless answer of large parts stops", async () => {
    let isClosed = false;
    const origin = await serve((_, response) => {
      const timer = setInterval(() => response.write("x".repeat(100_000)), 1);
      response.on("close", () => {
        clearInterval(timer);
        isClosed = true;
      });
    });

    expect(await failureOf(readAll(requestTo(origin)))).toMatchObject({ reason: "too_large" });
    await vi.waitFor(() => expect(isClosed).toBe(true));
  });
});

describe("cancelling", () => {
  /** The time from `abort` until the server sees that the connection is closed. */
  const closedAfter = async (since: number) => {
    await vi.waitFor(() => expect(provider.requests()[0]?.end).toBe("closed-by-client"));
    return (provider.requests()[0]?.endedAt ?? Infinity) - since;
  };

  it("before the answer closes the connection within a second", async () => {
    provider.use({ kind: "never" });
    const controller = new AbortController();
    const pending = guardedFetch(requestTo(provider.httpOrigin, { signal: controller.signal }));
    await vi.waitFor(() => expect(provider.requests()).toHaveLength(1));

    const since = Date.now();
    controller.abort();

    expect(await failureOf(pending)).toMatchObject({ reason: "aborted" });
    expect(await closedAfter(since)).toBeLessThan(1_000);
  });

  it("during the answer closes the connection within a second", async () => {
    provider.use({ kind: "endless" });
    const controller = new AbortController();
    const response = await guardedFetch(
      requestTo(provider.httpOrigin, { signal: controller.signal }),
    );

    const since = Date.now();
    controller.abort();

    expect(await failureOf(response.text())).toMatchObject({ reason: "aborted" });
    expect(await closedAfter(since)).toBeLessThan(1_000);
  });

  it("happens by itself when the reader has seen enough", async () => {
    provider.use({ kind: "endless" });
    const response = await guardedFetch(requestTo(provider.httpOrigin));

    const chunks = response.chunks();
    await chunks.next();
    await chunks.return();

    expect(await closedAfter(Date.now())).toBeLessThan(1_000);
  });

  it("before the request sends nothing", async () => {
    const signal = AbortSignal.abort(new Error("made up"));

    const failure = await failureOf(guardedFetch(requestTo(provider.httpOrigin, { signal })));

    expect(failure.reason).toBe("aborted");
    expect(provider.requests()).toHaveLength(0);
  });
});

describe("failures", () => {
  it("a server that is not there", async () => {
    await provider.stop();

    const failure = await failureOf(guardedFetch(requestTo(provider.httpOrigin)));

    expect(failure.reason).toBe("connection_failed");
    provider = await startMockProvider();
  });

  it("a connection that breaks in the middle", async () => {
    provider.use({ kind: "broken-stream" });

    expect(await failureOf(readAll(requestTo(provider.httpOrigin)))).toMatchObject({
      reason: "broken_stream",
    });
  });

  it("text that is no UTF-8", async () => {
    const origin = await serve((_, response) => response.end(Buffer.from([0x61, 0xff])));

    expect(await failureOf(readAll(requestTo(origin)))).toMatchObject({ reason: "malformed" });
  });

  it("never name the key or the address", async () => {
    const query = "made-up-query";
    const send = createGuardedFetch(() => Promise.reject(new Error(`${KEY} ${query}`)));
    const requests = [
      { url: `https://api.openai.com/v1?q=${query}` },
      { url: `https://elsewhere.invalid/v1?q=${query}` },
      { url: `http://elsewhere.invalid/v1?q=${query}` },
      { headers: { authorization: `${KEY}\n` + query } },
    ];

    for (const change of requests) {
      const failure = await failureOf(send(requestTo("https://api.openai.com", change)));
      const text = [String(failure), failure.stack, JSON.stringify(failure)].join("\n");
      expect(text).not.toMatch(/made-up-words|made-up-query|openai|elsewhere/);
      expect(failure.cause).toBeUndefined();
    }
  });
});
