/**
 * Checks what Playwright cannot click: the native item "Use selection in Luddy" in Chrome's
 * right-click menu, and that Chrome gives the address of the page with it. Luddy needs that address
 * to refuse text from private messages. Run it before each release, after `pnpm build`:
 *
 *   node scripts/probe-context-menu.mjs
 *
 * It uses the production build, made-up pages on this computer, and a screen of its own (Xvfb), so
 * it does not touch your mouse. It asks no real site. Linux only. Elsewhere, do the same by hand.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { stopRequest } from "./dev.mjs";
import { CHROME_116_PATH } from "./install-browsers.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ITEM = "use-selection";
const SCREEN = ["-screen", "0", "1280x960x24", "-nolisten", "tcp"];

/**
 * What Chrome told Luddy about a click on the item.
 * @typedef {{
 *   menuItemId: string | number,
 *   pageUrl: string | undefined,
 *   selectionText: string | undefined,
 * }} Click
 */
/** @typedef {{ post: Click | null, chat: Click | null, elsewhere: Click | null, isPanelOpen: boolean }} Seen */

/** @param {string} place @param {Click | null} click @param {string} path @returns {string[]} */
function problemsAt(place, click, path) {
  if (!click) return [`${place}: a click on the item did not come`];
  const { menuItemId, pageUrl, selectionText } = click;
  return [
    ...(menuItemId === ITEM ? [] : [`the item was ${menuItemId}`]),
    ...(pageUrl === `https://www.linkedin.com${path}` ? [] : [`the address was ${pageUrl}`]),
    ...(selectionText ? [] : [`the text was ${JSON.stringify(selectionText)}`]),
  ].map((problem) => `${place}: ${problem}`);
}

/** @param {Seen} seen */
export const problemsOf = ({ post, chat, elsewhere, isPanelOpen }) => [
  ...problemsAt("post", post, "/feed/update/1/"),
  ...problemsAt("messages", chat, "/messaging/thread/1/"),
  ...(elsewhere ? ["the item is offered on another site"] : []),
  ...(isPanelOpen ? [] : ["the click did not open the side panel"]),
];

/** @typedef {{ DISPLAY: string, XAUTHORITY: string }} ScreenEnvironment */

const COOKIE_NAME = "MIT-MAGIC-COOKIE-1";
const COOKIE_BYTES = 16;
/** Any computer and any number of a screen: the number is known only after the start. */
const WILD_FAMILY = Buffer.from([0xff, 0xff]);
const EMPTY = Buffer.alloc(0);

/** The one entry of a file for `-auth` and XAUTHORITY. Each field has its length before it. */
function newAuthority() {
  const fields = [EMPTY, EMPTY, Buffer.from(COOKIE_NAME), randomBytes(COOKIE_BYTES)];
  const withLength = fields.flatMap((field) => [Buffer.from([0, field.length]), field]);
  return Buffer.concat([WILD_FAMILY, ...withLength]);
}

/**
 * A screen that only a program with its cookie can use. Without one, every program of this user could
 * read what stands on it and press keys there.
 * @param {AbortSignal} signal ends the wait for the start
 */
export async function startScreen(signal) {
  const folder = await mkdtemp(join(tmpdir(), "luddy-screen-"));
  const XAUTHORITY = join(folder, "authority");
  await writeFile(XAUTHORITY, newAuthority(), { mode: 0o600 });
  const screen = spawn("Xvfb", ["-displayfd", "3", "-auth", XAUTHORITY, ...SCREEN], {
    stdio: ["ignore", "ignore", "ignore", "pipe"],
  });
  const ended = once(screen, "exit").catch(() => undefined); // It did not even start.
  const stop = async () => {
    screen.kill();
    await ended;
    await rm(folder, { recursive: true, force: true });
  };
  try {
    const output = /** @type {import("node:stream").Readable} */ (screen.stdio[3]);
    const number = await Promise.race([
      once(output, "data", { signal }),
      ended.then(() => Promise.reject(new Error("Xvfb ended"))),
    ]);
    const DISPLAY = `:${String(number[0]).trim()}`;
    return { env: /** @type {ScreenEnvironment} */ ({ DISPLAY, XAUTHORITY }), stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/* v8 ignore start -- It needs a screen and two browsers. The probe is itself the test of this part. */
async function main() {
  const signal = stopRequest(process);
  const screen = await startScreen(signal).catch((/** @type {unknown} */ cause) => {
    throw new Error("Not checked: this needs Xvfb, which did not start", { cause });
  });
  try {
    /** @type {{ module: typeof import("../tests/e2e/support/context-menu") }} */
    const { module } = await runnerImport(`${ROOT}tests/e2e/support/context-menu.ts`, {
      configFile: false,
      root: ROOT,
      logLevel: "error",
      resolve: { alias: { "@": `${ROOT}src` } },
    });
    let hasFailed = false;
    for (const path of [CHROME_116_PATH, undefined]) {
      if (path && !existsSync(path)) throw new Error("Not checked: run pnpm browsers:install");
      const { version, ...seen } = await module.clickItem({
        screen: screen.env,
        signal,
        executablePath: path,
      });
      const problems = problemsOf(seen);
      hasFailed ||= problems.length > 0;
      console.log(`Chrome ${version}: ${problems.length > 0 ? "FAILED" : "passed"}`);
      for (const problem of problems) console.log(`  ${problem}`);
    }
    if (hasFailed) process.exitCode = 1;
  } finally {
    await screen.stop();
  }
}

if (import.meta.main) {
  await main().catch((/** @type {unknown} */ error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
/* v8 ignore stop */
