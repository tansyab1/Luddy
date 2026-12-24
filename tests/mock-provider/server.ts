/**
 * Stands in for every AI provider and search service. It listens on loopback only, answers as the
 * test tells it to, and writes down what it was asked. Plain Node: no dependency.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createTlsServer } from "node:https";
import type { AddressInfo } from "node:net";
import { PROVIDER_RESPONSE_MAX_BYTES } from "@/shared/config/limits";
import type { ErrorCode } from "@/shared/messaging/errors";
import type { MockAnswer, MockFormat, MockReply, MockRequest } from "./format";
import { anthropic } from "./formats/anthropic";
import { compatible } from "./formats/compatible";
import { gemini } from "./formats/gemini";
import { ollama } from "./formats/ollama";
import { openai } from "./formats/openai";
import { secondSearch } from "./formats/second-search";
import { tavily } from "./formats/tavily";

const FORMATS: readonly MockFormat[] = [
  openai,
  anthropic,
  gemini,
  compatible,
  ollama,
  tavily,
  secondSearch,
];
/** Questions about a server on this computer, not to a model. */
export const MOCK_FACT_PATHS: ReadonlySet<string> = new Set([
  "/",
  "/api/tags",
  "/api/show",
  "/api/version",
]);
const ENDLESS_INTERVAL_MS = 10;
const SECRET_HEADER = /auth|key|token|cookie|secret/i;

/** `content` can depend on the request, for example to return as many drafts as were asked for. */
type Content = Readonly<{
  content?: unknown;
  sources?: MockAnswer["sources"];
}>;

export type Scenario =
  | (Readonly<{ kind: "success" | "cut-off" | "refusal" | "broken-stream" }> & Content)
  | (Readonly<{ kind: "slow"; delayMs: number }> & Content)
  | Readonly<{ kind: "bad-json" | "never" | "endless" | "too-large" | "redirect" }>
  | Readonly<{ kind: "error"; code: ErrorCode }>;

export type LoggedRequest = Readonly<{
  /** As the client sees it, for example `https://api.openai.com`. */
  origin: string;
  method: string;
  path: string;
  /** The value of every header that can hold a secret is replaced. */
  headers: Readonly<Record<string, string>>;
  body: unknown;
  /** Null: no format knows this path. */
  format: string | null;
  startedAt: number;
  end: "open" | "answered" | "broken" | "closed-by-client";
  endedAt: number | null;
}>;

async function readBody(request: IncomingMessage): Promise<unknown> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  const text = Buffer.concat(parts).toString("utf8");
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

const withoutSecrets = (headers: IncomingMessage["headers"]) =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      SECRET_HEADER.test(name) ? "(hidden)" : String(value),
    ]),
  );

const plain = (status: number, text: string): MockReply => ({
  status,
  contentType: "text/plain",
  chunks: [text],
});

function answerFor(scenario: Scenario, request: MockRequest): MockAnswer {
  const asked = "content" in scenario ? scenario.content : undefined;
  const content =
    typeof asked === "function" ? (asked as (r: MockRequest) => unknown)(request) : asked;
  const sources = ("sources" in scenario && scenario.sources) || [];
  switch (scenario.kind) {
    case "bad-json":
      return { content: '{"drafts": [this is not JSON', sources, end: "complete" };
    case "too-large":
      return { content: "x".repeat(PROVIDER_RESPONSE_MAX_BYTES + 1), sources, end: "complete" };
    case "refusal":
      return { content: content ?? "I cannot help with that.", sources, end: "refusal" };
    case "cut-off":
      return { content: content ?? { text: "A made-up answer." }, sources, end: "cut-off" };
    default:
      return { content: content ?? "A made-up answer.", sources, end: "complete" };
  }
}

function replyFor(format: MockFormat, scenario: Scenario, request: MockRequest): MockReply {
  if (scenario.kind !== "error") return format.answer(request, answerFor(scenario, request));
  const error = format.errors[scenario.code];
  if (!error) return plain(501, `The mock format ${format.name} has no error ${scenario.code}.`);
  return {
    status: error.status,
    contentType: "application/json",
    chunks: [JSON.stringify(error.body)],
  };
}

const firstHalf = (text: string) => text.slice(0, Math.ceil(text.length / 2));

function breakOff(response: ServerResponse, { chunks }: MockReply) {
  // The part must leave before the connection breaks, or the client sees no answer at all.
  response.write(firstHalf(chunks.join("")), () => response.destroy());
}

function goOn(response: ServerResponse, { chunks, filler = " " }: MockReply) {
  response.write(chunks[0] ?? filler);
  const timer = setInterval(() => {
    if (!response.writableNeedDrain) response.write(filler);
  }, ENDLESS_INTERVAL_MS);
  response.on("close", () => clearInterval(timer));
}

function send(response: ServerResponse, scenario: Scenario, reply: MockReply) {
  response.writeHead(reply.status, { "content-type": reply.contentType });
  if (scenario.kind === "broken-stream") return breakOff(response, reply);
  if (scenario.kind === "endless") return goOn(response, reply);
  for (const chunk of reply.chunks) response.write(chunk);
  response.end();
}

function respond(
  response: ServerResponse,
  scenario: Scenario,
  request: MockRequest,
  format: MockFormat | undefined,
) {
  if (!format)
    return send(response, { kind: "success" }, plain(404, "No mock format has this path."));
  if (scenario.kind === "never") return;
  if (scenario.kind === "redirect") {
    response.writeHead(307, { location: "/redirected" }).end();
    return;
  }
  const reply = replyFor(format, scenario, request);
  if (scenario.kind !== "slow") return send(response, scenario, reply);
  const timer = setTimeout(() => send(response, scenario, reply), scenario.delayMs);
  response.on("close", () => clearTimeout(timer));
}

/** The log. Entries are replaced, never changed, so a test can keep what it read. */
function createLog() {
  let entries: readonly (LoggedRequest & { id: number })[] = [];
  let nextId = 0;
  return {
    add: (entry: Omit<LoggedRequest, "startedAt" | "end" | "endedAt">) => {
      const id = nextId++;
      entries = [...entries, { ...entry, id, startedAt: Date.now(), end: "open", endedAt: null }];
      return (end: LoggedRequest["end"]) => {
        entries = entries.map((one) =>
          one.id === id ? { ...one, end, endedAt: Date.now() } : one,
        );
      };
    },
    read: (): readonly LoggedRequest[] => entries,
    clear: () => {
      entries = [];
    },
  };
}

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(0, "127.0.0.1", resolve);
  });
  return (server.address() as AddressInfo).port;
}

const stop = (server: Server) =>
  new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });

type Options = Readonly<{
  /** With a certificate it also answers HTTPS, for hosts that a browser maps to it. */
  tls?: Readonly<{ key: string; cert: string }>;
}>;

export async function startMockProvider({ tls }: Options = {}) {
  const log = createLog();
  let scenarios: readonly Scenario[] = [{ kind: "success" }];
  let imitated: MockFormat["facts"];

  const handle = async (scheme: string, incoming: IncomingMessage, response: ServerResponse) => {
    const { method = "", url: path = "" } = incoming;
    const request = { method, path, body: await readBody(incoming) };
    const format = FORMATS.find((one) => one.matches(request));
    const finish = log.add({
      ...request,
      origin: `${scheme}://${incoming.headers.host}`,
      headers: withoutSecrets(incoming.headers),
      format: format?.name ?? null,
    });
    const fact = imitated?.(request) ?? format?.facts?.(request);
    const [next = { kind: "success" } as const, ...rest] = scenarios;
    // An unknown path or a fact must not use up a scenario that was meant for a provider.
    if (format && !fact && rest.length > 0) scenarios = rest;
    const scenario: Scenario = fact ? { kind: "success" } : next;
    response.on("close", () => {
      if (response.writableFinished) return finish("answered");
      finish(scenario.kind === "broken-stream" ? "broken" : "closed-by-client");
    });
    if (fact) send(response, scenario, fact);
    else respond(response, scenario, request, format);
  };
  const listener = (scheme: string) => (incoming: IncomingMessage, response: ServerResponse) => {
    handle(scheme, incoming, response).catch((error: unknown) => response.destroy(error as Error));
  };

  const http = createServer(listener("http"));
  const https = tls ? createTlsServer(tls, listener("https")) : null;
  return {
    httpOrigin: `http://127.0.0.1:${await listen(http)}`,
    httpsPort: https ? await listen(https) : null,
    /** Sets the answers from now on, in this order. The last one is used for all later requests. */
    use: (...next: [Scenario, ...Scenario[]]) => {
      scenarios = next;
    },
    /** Answers like this while `work` runs, and then forgets it. For the setup before a test. */
    during: async (scenario: Scenario, work: () => Promise<void>) => {
      const later = scenarios;
      scenarios = [scenario];
      await work();
      scenarios = later;
      log.clear();
    },
    /** What the server says about itself from now on, for example that it is another program. */
    imitate: (facts: MockFormat["facts"]) => {
      imitated = facts;
    },
    requests: log.read,
    clear: log.clear,
    stop: async () => {
      await stop(http);
      if (https) await stop(https);
    },
  };
}

export type MockProvider = Awaited<ReturnType<typeof startMockProvider>>;
