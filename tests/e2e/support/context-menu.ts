/** The part of `scripts/probe-context-menu.mjs` that drives the browser. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page, type Worker } from "@playwright/test";
import { startLinkedInServer } from "../../fixtures/linkedin/server";
import { startMockProvider } from "../../mock-provider/server";
import { type Started, startWithWorker } from "./browser-start";
import { createCertificate } from "./certificate";
import { hostRules, LINKEDIN_ORIGIN } from "./hosts";
import { setUp } from "./set-up";

const EXTENSION = fileURLToPath(new URL("../../../.output/production/chrome-mv3", import.meta.url));
const RIGHT_CLICK = fileURLToPath(new URL("../../../scripts/right-click.py", import.meta.url));
/** The first letter of the item. Chrome's menu starts the only item with it. */
const ITEM_KEY = "u";
const CLICK_LIMIT_MS = 6_000;
const INTO_TEXT_PX = 20;

type Click = Readonly<{
  menuItemId: string | number;
  pageUrl: string | undefined;
  selectionText: string | undefined;
}>;
/** Where the screen is, and the file with its cookie. */
type Screen = Readonly<{ DISPLAY: string; XAUTHORITY: string }>;
type Request = Readonly<{ screen: Screen; signal: AbortSignal; executablePath?: string }>;
type Seen = typeof globalThis & { seenClick?: Click | null };

const listen = (worker: Worker) =>
  worker.evaluate(() => {
    chrome.contextMenus.onClicked.addListener(({ menuItemId, pageUrl, selectionText }) => {
      (globalThis as Seen).seenClick = { menuItemId, pageUrl, selectionText };
    });
  });

/**
 * The heading is the largest text. Beside an open side panel Chrome draws a frame of some pixels
 * around the page, which no page can measure, and a click must still meet the text.
 */
const TEXT = "h1";

/** Without a limit a display that does not answer would hold the test for ever. */
export function rightClick(
  point: readonly number[],
  env: NodeJS.ProcessEnv,
  limitMs = CLICK_LIMIT_MS,
): void {
  const place = point.map((one) => String(Math.round(one)));
  const limit = { timeout: limitMs, killSignal: "SIGKILL" } as const;
  execFileSync("python3", [RIGHT_CLICK, ...place, ITEM_KEY], { env, ...limit });
}

/** Selects the heading, right-clicks it on the real screen and presses the item's key. */
async function useItem(page: Page, worker: Worker, screen: Screen): Promise<Click | null> {
  await worker.evaluate(() => void ((globalThis as Seen).seenClick = null));
  await page.bringToFront();
  const words = page.locator(TEXT);
  await words.selectText();
  const box = await words.boundingBox();
  if (!box) throw new Error("The page shows no text");
  const place = await page.evaluate(() => [screenX, screenY + outerHeight - innerHeight] as const);
  const point = [place[0] + box.x + INTO_TEXT_PX, place[1] + box.y + box.height / 2];
  rightClick(point, { ...process.env, ...screen });
  const end = Date.now() + CLICK_LIMIT_MS;
  while (Date.now() < end) {
    const click = await worker.evaluate(() => (globalThis as Seen).seenClick ?? null);
    if (click) return click;
    await page.waitForTimeout(100);
  }
  return null;
}

async function setUpAndClick({ context, worker }: Started, screen: Screen) {
  const app = await context.newPage();
  await app.goto(new URL("/app.html#/data", worker.url()).href);
  await setUp(app, { mode: "side-panel", provider: null });
  await app.close();
  await listen(worker);

  const page = await context.newPage();
  // A page of another site, made up like the others. It shows that a click can also bring nothing.
  await page.route("http://127.0.0.1:9/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Words on another site</h1>" }),
  );
  await page.goto("http://127.0.0.1:9/");
  const elsewhere = await useItem(page, worker, screen);
  await page.goto(`${LINKEDIN_ORIGIN}/feed/`);
  // LinkedIn changes the address without loading a page.
  await page.evaluate(() => {
    history.pushState({}, "", "/messaging/thread/1/");
  });
  const chat = await useItem(page, worker, screen);
  await page.evaluate(() => {
    history.pushState({}, "", "/feed/update/1/");
  });
  const post = await useItem(page, worker, screen);
  const panels = await worker.evaluate(() =>
    chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] }),
  );
  return { post, chat, elsewhere, isPanelOpen: panels.length > 0 };
}

/** Starts the browser on that screen. Without a path it is Playwright's own Chromium. */
export async function clickItem({ screen, signal, executablePath }: Request) {
  const certificate = createCertificate();
  const linkedin = await startLinkedInServer(certificate);
  const provider = await startMockProvider({ tls: certificate });
  const profile = mkdtempSync(join(tmpdir(), "luddy-probe-"));
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      ...(executablePath ? { executablePath } : { channel: "chromium" }),
      headless: false,
      viewport: null,
      env: { ...process.env, ...screen },
      // The probe handles the signals: Playwright would end the program before the clean-up.
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        `--host-resolver-rules=${hostRules({ linkedin, provider })}`,
        "--ignore-certificate-errors",
        "--window-position=0,0",
        "--window-size=1200,900",
        "--ozone-platform=x11",
      ],
    });
  const beforeNext = () => {
    rmSync(profile, { recursive: true, force: true });
    mkdirSync(profile);
  };
  try {
    const started = await startWithWorker({ launch, extension: EXTENSION, beforeNext });
    // Whatever waits for the browser then fails, and the folders and servers are cleaned up below.
    signal.addEventListener("abort", () => void started.context.close());
    try {
      signal.throwIfAborted();
      const version = started.context.browser()?.version() ?? "unknown";
      return { version, ...(await setUpAndClick(started, screen)) };
    } finally {
      await started.context.close();
    }
  } finally {
    rmSync(profile, { recursive: true, force: true });
    await provider.stop();
    await linkedin.stop();
  }
}
