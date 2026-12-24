/**
 * Lighthouse on Luddy's own pages, as they are packaged: `pnpm test:lighthouse` (NR-002, NR-004).
 *
 * Lighthouse 13.8.0 takes a `chrome-extension:` address, but finds no start of the page load in the
 * recording (`NO_NAVSTART`), because it knows only web addresses there. So the way of architecture §8
 * is used: the built files come from this computer over HTTP, with a stand-in for `chrome.*`. What the
 * stand-in answers was recorded from the same pages in the real extension a moment before.
 *
 * The browser finds no host but this computer, and a request to anywhere else is a failure of its own.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { availableParallelism, loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import lighthouse, { desktopConfig } from "lighthouse";
import { recordAnswers, startPageServer, textOf } from "./pages.mjs";

const EXTENSION = fileURLToPath(new URL("../../.output/production/chrome-mv3", import.meta.url));
/** Architecture §8. In percent, as Lighthouse shows them. */
/** @type {Record<string, number>} */
const LEAST = { performance: 90, accessibility: 95 };
/** @type {[name: string, path: string][]} */
const PAGES = [
  ["App page, first start", "app.html#/consent"],
  ["App page, stored data", "app.html#/data"],
  ["Side panel page", "sidepanel.html"],
];

/**
 * What this file reads of a result. Lighthouse's own types need packages that are not installed.
 * @typedef {{ score: number | null, displayValue?: string, details?: { items?: { url: string }[] } }} Audit
 * @typedef {{
 *   runtimeError?: { code: string, message: string },
 *   categories: Record<string, { score: number | null, auditRefs: { id: string, weight: number }[] }>,
 *   audits: Record<string, Audit>,
 * }} Report
 */

/** @returns {Promise<number>} */
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 0;
      server.close(() => resolve(port));
    });
  });

/** @param {string} line */
const say = (line) => process.stdout.write(`${line}\n`);

/**
 * What Lighthouse itself says about one page, and what is wrong with it.
 * @param {[name: string, path: string]} page
 * @param {{ origin: string, port: number }} browser
 * @returns {Promise<string[]>}
 */
async function examine([name, path], { origin, port }) {
  const url = `${origin}/${path}`;
  const flags = { port, disableStorageReset: true };
  const categories = Object.keys(LEAST);
  const result = /** @type {{ lhr: Report } | undefined} */ (
    /** @type {unknown} */ (
      await lighthouse(url, { ...flags, onlyCategories: categories }, desktopConfig)
    )
  );
  if (!result) return [`${name}: Lighthouse gave no result`];
  const { lhr } = result;
  if (lhr.runtimeError) return [`${name}: ${lhr.runtimeError.code} ${lhr.runtimeError.message}`];
  const load = `load ${(loadavg()[0] ?? 0).toFixed(0)} on ${availableParallelism()} cores`;
  const problems = Object.entries(LEAST).flatMap(([category, least]) => {
    const { score = null, auditRefs = [] } = lhr.categories[category] ?? {};
    // Without a score, a part of the page could not be examined. That is no pass.
    const percent = score === null ? Number.NaN : Math.round(score * 100);
    say(
      `${percent >= least ? "ok  " : "LOW "} ${name}, ${category}: ${percent} of ${least}, ${load}`,
    );
    const failed = auditRefs
      .filter(({ id: audit, weight }) => weight > 0 && (lhr.audits[audit]?.score ?? 1) < 0.9)
      .map(({ id: audit }) => `${audit} ${lhr.audits[audit]?.displayValue ?? ""}`.trim());
    if (failed.length > 0) say(`     below 90: ${failed.join(", ")}`);
    return percent >= least ? [] : [`${name}: ${category} is ${percent}, not ${least}`];
  });
  const outside = (lhr.audits["network-requests"]?.details?.items ?? [])
    .map(({ url: requested }) => requested)
    .filter((requested) => !requested.startsWith(`${origin}/`) && !requested.startsWith("data:"));
  return [...problems, ...outside.map((one) => `${name}: asked for ${one}`)];
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "luddy-lighthouse-"));
  const port = await freePort();
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      `--remote-debugging-port=${port}`,
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ],
  });
  let server;
  try {
    const [running] = context.serviceWorkers();
    const worker = running ?? (await context.waitForEvent("serviceworker"));
    const { answers, texts } = await recordAnswers(
      context,
      PAGES.map(([, path]) => `chrome-extension://${new URL(worker.url()).host}/${path}`),
    );
    server = await startPageServer(EXTENSION, answers);
    const { origin } = server;
    /** @type {string[]} */
    let problems = [];
    // A stand-in that shows something else than the extension would make every number worthless.
    const page = await context.newPage();
    for (const [index, [name, path]] of PAGES.entries()) {
      const text = await textOf(page, `${origin}/${path}`);
      if (text !== texts[index]) problems = [...problems, `${name}: not as in the extension`];
      say(`     ${name} shows: ${text.replaceAll(/\s+/g, " ").slice(0, 70)}`);
    }
    await page.close();
    // One after the other: two at once would measure each other.
    for (const one of PAGES) problems = [...problems, ...(await examine(one, { origin, port }))];
    if (problems.length === 0) return;
    say(`\nFailed:\n${problems.join("\n")}`);
    process.exitCode = 1;
  } finally {
    await server?.stop();
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

await main();
