/**
 * Sets Luddy up with the same messages as the setup pages, so nothing starts in a state that no user
 * can reach. It does not import Playwright's test runner: `demo.ts` uses it too.
 */
import type { Page } from "@playwright/test";
import { DISCLOSURE_VERSION } from "../../../src/shared/config/disclosure";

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

/** Runs the connection test, without which no provider can be used. */
async function testConnection(app: App, target: string, destinationId: string): Promise<void> {
  const last = await app.evaluate(
    (request) =>
      new Promise<{ type: string }>((resolve) => {
        const port = chrome.runtime.connect({ name: "job" });
        port.onMessage.addListener((event: { type: string }) => {
          if (event.type !== "progress") resolve(event);
        });
        port.postMessage(request);
      }),
    { v: 1, requestId: "setup", kind: "test", target, destinationId },
  );
  if (last.type !== "result") throw new Error(`The test failed: ${JSON.stringify(last)}`);
}

async function connect(app: App, provider: keyof typeof PROVIDERS): Promise<void> {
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
  await testConnection(app, provider, destination.destinationId);
  await send(app, { type: "settings.use-provider", provider });
}

async function connectSearch(app: App, source: NonNullable<Setup["search"]>): Promise<void> {
  if (source === "native")
    return void (await send(app, { type: "settings.set-search-source", source }));
  const baseUrl = "https://api.tavily.com";
  const key = { value: MADE_UP_KEY, keyMode: "stored", baseUrl };
  await send(app, { type: "secret.set", id: "search:tavily", ...key });
  // A test that works makes the service the source. The ID is that of `search-service.ts`, which
  // cannot be loaded here: it needs the constants of a build.
  await testConnection(app, source, `search-${source}`);
}

/** Does the setup from `app`, a tab with the app page. The mock provider must answer the test. */
export async function setUp(app: App, { mode, provider, search }: Setup): Promise<void> {
  await send(app, { type: "consent.agree", disclosureVersion: DISCLOSURE_VERSION });
  await send(app, { type: "mode.set", mode });
  if (provider) await connect(app, provider);
  if (search) await connectSearch(app, search);
}
