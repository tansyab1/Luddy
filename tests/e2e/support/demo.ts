/** What `scripts/dev.mjs` shows: the development build, set up, with made-up servers around it. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium } from "@playwright/test";
import { startLinkedInServer } from "../../fixtures/linkedin/server";
import { madeUpAnswer } from "../../mock-provider/answers";
import { startMockProvider } from "../../mock-provider/server";
import { createCertificate } from "./certificate";
import { hostRules, LINKEDIN_ORIGIN } from "./hosts";
import { setUp } from "./set-up";

const EXTENSION = fileURLToPath(new URL("../../../.output/dev/chrome-mv3", import.meta.url));

type Options = Readonly<{
  /** Where the pages of the development build load their code from. */
  devServer: string;
  isHeadless: boolean;
}>;
type Stop = () => Promise<void> | void;

/** Stops in the opposite order, and goes on when one does not stop. */
async function stopAll(stops: readonly Stop[]): Promise<void> {
  const results = [];
  for (const stop of stops.toReversed()) {
    results.push(...(await Promise.allSettled([Promise.resolve().then(stop)])));
  }
  const failed = results.find(({ status }) => status === "rejected");
  if (failed) throw new Error("A part of the demo did not stop", { cause: failed });
}

/** Luddy opens its setup page when it is installed. That page sends the setup and shows its end. */
async function showLuddy(context: BrowserContext): Promise<void> {
  const [first] = context.pages();
  const isSetup = (url: string) => url.endsWith("/app.html#/consent");
  const page =
    context.pages().find((one) => isSetup(one.url())) ??
    (await context.waitForEvent("page", (one) => isSetup(one.url())));
  await page.waitForLoadState();
  await setUp(page, { mode: "side-panel", provider: "openai" });
  await page.goto(page.url().replace("#/consent", "#/finish"));
  // The step before the end offers a voice. This setup has none.
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  const feed = first && first !== page ? first : await context.newPage();
  await feed.goto(`${LINKEDIN_ORIGIN}/feed/`);
  await feed.bringToFront();
}

async function start({ devServer, isHeadless }: Options, stops: Stop[]) {
  const certificate = createCertificate();
  const linkedin = await startLinkedInServer(certificate);
  stops.push(linkedin.stop);
  const provider = await startMockProvider({ tls: certificate });
  stops.push(provider.stop);
  provider.use({ kind: "success", content: madeUpAnswer });

  const profile = mkdtempSync(join(tmpdir(), "luddy-dev-"));
  stops.push(() => {
    rmSync(profile, { recursive: true, force: true });
  });
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: isHeadless,
    viewport: null,
    // `scripts/dev.mjs` handles the signals: Playwright would end the program before the clean-up.
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      `--host-resolver-rules=${hostRules({ linkedin, provider, devServer })}`,
      "--ignore-certificate-errors",
    ],
  });
  stops.push(() => context.close());
  const finished = new Promise<void>((resolve) => context.once("close", () => resolve()));
  await showLuddy(context);
  return { context, finished };
}

export async function startDemo(options: Options) {
  const stops: Stop[] = [];
  const stop = () => stopAll(stops);
  try {
    return { ...(await start(options, stops)), stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
