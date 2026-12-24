/**
 * Starts a browser with Luddy and hands out its worker.
 *
 * In about 1 of 100 starts of Chrome 116 Playwright never learns of a worker that runs well (4 of 319
 * bare starts, current Chromium 0 of 163). The test then waited until its limit. Such a browser is
 * closed before the test begins, and a new one is started. A worker that does not answer is a fault
 * of Luddy: then nothing is started again, and the test fails.
 */
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import type { BrowserContext, Page, Worker } from "@playwright/test";

const MOST_STARTS = 3;
/** Half of the browsers name their worker within 0.6 s. A slow one is found below all the same. */
const SEEN_MS = 2_000;
const ANSWER_MS = 15_000;

export type Started = Readonly<{ context: BrowserContext; worker: Worker }>;
type Request = Readonly<{
  launch: () => Promise<BrowserContext>;
  /** The folder of the extension. */
  extension: string;
  /** Runs before each new start, for example to empty the profile. */
  beforeNext?: () => void;
  /** Says that a browser was started again. */
  note?: (words: string) => void;
  seenMs?: number;
  answerMs?: number;
}>;

/** Chrome makes the ID of an extension without a key from the path of its folder. */
export function extensionIdOf(folder: string): string {
  const digest = createHash("sha256").update(realpathSync(folder)).digest("hex").slice(0, 32);
  return [...digest].map((digit) => String.fromCharCode(97 + parseInt(digit, 16))).join("");
}

/** Asks Luddy's worker something harmless from a page of Luddy. Throws if no answer of Luddy comes. */
async function askWorker(page: Page, address: string, limitMs: number): Promise<void> {
  const ask = async () => {
    await page.goto(address);
    return page.evaluate(() =>
      chrome.runtime.sendMessage<object, { ok?: unknown } | undefined>({ v: 1, type: "state.get" }),
    );
  };
  const waiting = new AbortController();
  const limit = delay(limitMs, undefined, { signal: waiting.signal }).catch(() => undefined);
  const answer = await Promise.race([ask(), limit]).finally(() => waiting.abort());
  if (answer?.ok !== true) throw new Error("Luddy's worker does not answer");
}

/** The worker, or null if it answers but Playwright does not see it. */
async function findWorker(
  context: BrowserContext,
  { extension, seenMs = SEEN_MS, answerMs = ANSWER_MS }: Request,
): Promise<Worker | null> {
  const seen = () => context.serviceWorkers()[0];
  // Without the event the question below decides, so its error says nothing yet.
  const announced = () =>
    context.waitForEvent("serviceworker", { timeout: seenMs }).catch(() => undefined);
  const worker = seen() ?? (await announced());
  if (worker) return worker;
  const page = await context.newPage();
  await askWorker(page, `chrome-extension://${extensionIdOf(extension)}/app.html`, answerMs);
  const late = seen();
  if (late) await page.close();
  return late ?? null;
}

const print = (words: string) => void process.stderr.write(`${words}\n`);

export async function startWithWorker(request: Request): Promise<Started> {
  const { launch, beforeNext, note = print } = request;
  for (let start = 1; start <= MOST_STARTS; start += 1) {
    const context = await launch();
    let worker: Worker | null = null;
    try {
      worker = await findWorker(context, request);
    } finally {
      if (!worker) await context.close();
    }
    if (worker) return { context, worker };
    if (start === MOST_STARTS) break;
    beforeNext?.();
    note(
      `[browser] The worker answers, but Playwright does not see it: start ${start + 1} of ${MOST_STARTS}`,
    );
  }
  throw new Error(`Playwright did not see the worker in ${MOST_STARTS} starts`);
}
