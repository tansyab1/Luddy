/**
 * Sets Luddy up with the same messages as the setup pages, so nothing starts in a state that no user
 * can reach. It does not import Playwright's test runner: `demo.ts` uses it too.
 */
import type { Page } from "@playwright/test";
import { DISCLOSURE_VERSIONS } from "../../../src/shared/config/disclosure-versions";

/** All that the setup needs, so that a tab without Playwright can be set up too. */
export type App = Pick<Page, "evaluate">;

type Entry = Readonly<{ model: string; baseUrl: string; hasKey: boolean }>;
/** One entry for each adapter that exists. The browser under test maps each address to the mock. */
const PROVIDERS = {
  openai: { model: "gpt-6.2-sol", baseUrl: "https://api.openai.com", hasKey: true },
  anthropic: { model: "claude-opus-5-6", baseUrl: "https://api.anthropic.com", hasKey: true },
  gemini: {
    model: "gemini-4-carbon",
    baseUrl: "https://generativelanguage.googleapis.com",
    hasKey: true,
  },
  compatible: { model: "made-up-model", baseUrl: "http://localhost:11434/v1", hasKey: false },
  ollama: { model: "made-up-model:8b", baseUrl: "http://127.0.0.1:11434", hasKey: false },
} as const satisfies Record<string, Entry>;

export const MADE_UP_KEY = "made-up-words-for-a-test-wxyz";

export type Setup = Readonly<{
  mode: "side-panel" | "in-page";
  /** Null: no AI is connected. */
  provider: keyof typeof PROVIDERS | null;
  /** Where searches go. Without it, the source that a new Luddy has. */
  search?: "native" | "tavily";
}>;

async function send(app: App, message: object): Promise<unknown> {
  const answer = await app.evaluate(
    (one) => chrome.runtime.sendMessage<object, unknown>({ v: 1, ...one }),
    message,
  );
  const { ok, data } = (answer ?? {}) as { ok?: boolean; data?: unknown };
  if (!ok) throw new Error(`Luddy refused the setup: ${JSON.stringify({ message, answer })}`);
  return data;
}

/** Chrome drops every connection when another program changes the network of the computer. */
export const NETWORK_CHANGED = "net::ERR_NETWORK_CHANGED";
/** Luddy's words for a request that got no answer: from another computer, and from this one. */
const LOST = new Set(["E6", "E11"]);
export const MOST_TRIES = 3;
export const printNote = (words: string): void => {
  process.stderr.write(`${words}\n`);
};

/** Which requests of the worker failed, in the words of the browser itself. */
export type BrowserReport = Readonly<{
  /** The errors since the last call. With `wait` it gives an error a moment to arrive. */
  takeFailures: (options: { wait: boolean }) => Promise<readonly string[]>;
  note?: (words: string) => void;
}>;
type LastEvent = Readonly<{ type: string; error?: Readonly<{ code: string }> }>;

/** Runs the connection test, without which no provider can be used. */
const askForTest = (app: App, target: string, destinationId: string) =>
  app.evaluate(
    (request) =>
      new Promise<LastEvent>((resolve) => {
        const port = chrome.runtime.connect({ name: "job" });
        port.onMessage.addListener((event: LastEvent) => {
          if (event.type !== "progress") resolve(event);
        });
        port.postMessage(request);
      }),
    { v: 1, requestId: "setup", kind: "test", target, destinationId },
  );

/**
 * Other programs on the computer can change its network, and Chrome then drops every connection, also
 * those to the mock. Only for this error, and only here in the setup, the test is asked for again.
 */
async function testConnection(
  app: App,
  target: string,
  destinationId: string,
  report?: BrowserReport,
): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    await report?.takeFailures({ wait: false });
    const last = await askForTest(app, target, destinationId);
    if (last.type === "result") return;
    const isLost = LOST.has(last.error?.code ?? "");
    const failures = isLost ? await report?.takeFailures({ wait: true }) : undefined;
    const hasNetworkChanged =
      failures && failures.length > 0 && failures.every((one) => one === NETWORK_CHANGED);
    if (!hasNetworkChanged || attempt === MOST_TRIES) {
      throw new Error(`The test failed: ${JSON.stringify({ last, failures })}`);
    }
    const print = report?.note ?? printNote;
    print(`[setup] The browser reported ${NETWORK_CHANGED}: try ${attempt + 1} of ${MOST_TRIES}`);
  }
}

async function connect(
  app: App,
  provider: keyof typeof PROVIDERS,
  report?: BrowserReport,
): Promise<void> {
  const { hasKey, ...fields } = PROVIDERS[provider];
  const id = `provider:${provider}`;
  const saved = await send(app, { type: "settings.save-provider", provider, ...fields });
  if (hasKey) {
    await send(app, {
      type: "secret.set",
      id,
      value: MADE_UP_KEY,
      keyMode: "stored",
      baseUrl: fields.baseUrl,
    });
  }
  const { destination } = saved as { destination: { destinationId: string } };
  await testConnection(app, provider, destination.destinationId, report);
  await send(app, { type: "settings.use-provider", provider });
}

async function connectSearch(
  app: App,
  source: NonNullable<Setup["search"]>,
  report?: BrowserReport,
): Promise<void> {
  if (source === "native")
    return void (await send(app, { type: "settings.set-search-source", source }));
  const baseUrl = "https://api.tavily.com";
  const key = { value: MADE_UP_KEY, keyMode: "stored", baseUrl };
  await send(app, { type: "secret.set", id: "search:tavily", ...key });
  // A test that works makes the service the source. The ID is that of `search-service.ts`, which
  // cannot be loaded here: it needs the constants of a build.
  await testConnection(app, source, `search-${source}`, report);
}

/** Some tests make a build of their own, so the worker says which text it has: it refuses the other. */
export async function agree(app: App): Promise<void> {
  const { withInPage, withoutInPage } = DISCLOSURE_VERSIONS;
  const agreeTo = (disclosureVersion: number) =>
    send(app, { type: "consent.agree", disclosureVersion });
  await agreeTo(withInPage).catch(() => agreeTo(withoutInPage));
}

/** Does the setup from `app`, a tab with the app page. The mock provider must answer the test. */
export async function setUp(
  app: App,
  { mode, provider, search }: Setup,
  report?: BrowserReport,
): Promise<void> {
  await agree(app);
  await send(app, { type: "mode.set", mode });
  if (provider) await connect(app, provider, report);
  if (search) await connectSearch(app, search, report);
}
