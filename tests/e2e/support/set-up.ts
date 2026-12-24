/**
 * Sets Luddy up with the same messages as the setup pages, so nothing starts in a state that no user
 * can reach. It does not import Playwright's test runner: `demo.ts` uses it too.
 */
import type { Page } from "@playwright/test";
import { DISCLOSURE_VERSION } from "../../../src/shared/config/disclosure";

/** One entry for each adapter that exists. A provider task adds its own. */
const PROVIDERS = {
  openai: { model: "gpt-6.2-sol", baseUrl: "https://api.openai.com" },
} as const;

export const MADE_UP_KEY = "made-up-words-for-a-test-wxyz";

export type Setup = Readonly<{
  mode: "side-panel" | "in-page";
  /** Null: no AI is connected. */
  provider: keyof typeof PROVIDERS | null;
}>;

const messagesFor = ({ mode, provider }: Setup): readonly object[] => [
  { type: "consent.agree", disclosureVersion: DISCLOSURE_VERSION },
  { type: "mode.set", mode },
  ...(provider
    ? [
        { type: "settings.save-provider", provider, ...PROVIDERS[provider] },
        {
          type: "secret.set",
          id: `provider:${provider}`,
          value: MADE_UP_KEY,
          keyMode: "stored",
        },
        { type: "settings.use-provider", provider },
      ]
    : []),
];

/** Sends the messages of the setup from `app`, a tab with the app page. Nothing leaves the browser. */
export async function setUp(app: Page, setup: Setup): Promise<void> {
  for (const message of messagesFor(setup)) {
    const answer = await app.evaluate(
      (one) => chrome.runtime.sendMessage<object, unknown>({ v: 1, ...one }),
      message,
    );
    if (!(answer as { ok?: boolean } | undefined)?.ok) {
      throw new Error(`Luddy refused the setup: ${JSON.stringify({ message, answer })}`);
    }
  }
}
