/**
 * `pnpm dev`: Luddy in a Chromium of its own, with a made-up LinkedIn page and a made-up OpenAI.
 * Needs no key, model or account. The browser reaches only servers on this computer, and its profile
 * is a temporary folder. Close the browser or press Ctrl+C to stop everything.
 * `--headless` shows no window.
 */
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { createServer } from "wxt";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MOCK_HOST = "https://api.openai.com/*";
const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

/**
 * @typedef {{ stop: () => Promise<void>, finished?: Promise<void> }} Running
 * @typedef {() => Promise<Running>} Part
 */

/**
 * Later signals change nothing, so that an impatient second Ctrl+C leaves no part behind.
 * @param {Pick<NodeJS.EventEmitter, "on">} program
 */
export function stopRequest(program) {
  const asked = new AbortController();
  for (const name of STOP_SIGNALS) program.on(name, () => asked.abort());
  return asked.signal;
}

/**
 * Vite ends the whole program by itself on SIGTERM and when the input ends, before the browser and
 * its profile are gone. The returned function takes out every listener that came after this call.
 * @param {NodeJS.EventEmitter} source
 * @param {readonly string[]} names
 */
export function keepListeners(source, names) {
  const kept = new Map(names.map((name) => [name, new Set(source.listeners(name))]));
  return () => {
    for (const [name, listeners] of kept) {
      for (const listener of source.listeners(name)) {
        if (!listeners.has(listener)) {
          source.off(name, /** @type {(...args: unknown[]) => void} */ (listener));
        }
      }
    }
  };
}

/**
 * Pages of the development build load their font from WXT's server and hear from it when to reload.
 * WXT itself opens only `script-src` for it.
 * @param {string} policy
 * @param {string} origin
 */
export const developmentPolicy = (policy, origin) =>
  policy
    .replace(/font-src [^;]*/, `$& ${origin}`)
    .replace(/connect-src [^;]*/, `$& ${origin.replace("http", "ws")}`);

/** @param {readonly Running[]} running @param {AbortSignal} signal */
const untilDone = (running, signal) =>
  Promise.race([
    new Promise((resolve) => {
      if (signal.aborted) resolve(undefined);
      else signal.addEventListener("abort", resolve, { once: true });
    }),
    ...running.flatMap(({ finished }) => finished ?? []),
  ]);

/**
 * The last one first. One that does not stop does not keep the others running.
 * @param {readonly Running[]} running
 */
async function stopAll(running) {
  /** @type {unknown[]} */
  const problems = [];
  for (const { stop } of running.toReversed()) {
    await stop().catch((/** @type {unknown} */ problem) => problems.push(problem));
  }
  if (problems.length > 0) throw new AggregateError(problems, "Not everything was stopped");
}

/**
 * Starts the parts in order, waits for `signal` or for a part that finishes, and stops all of them.
 * @param {readonly Part[]} parts
 * @param {AbortSignal} signal
 */
export async function runDev(parts, signal) {
  /** @type {Running[]} */
  const running = [];
  try {
    for (const start of parts) {
      if (!signal.aborted) running.push(await start());
    }
    await untilDone(running, signal);
  } catch (error) {
    await stopAll(running).catch(console.error); // The first error says more, so it goes on.
    throw error;
  }
  await stopAll(running);
}

/** @returns {Promise<Running & { origin: string }>} */
async function startExtension() {
  const removers = [keepListeners(process, STOP_SIGNALS), keepListeners(process.stdin, ["end"])];
  const server = await createServer({
    root: ROOT,
    mode: "dev",
    webExt: { disabled: true },
    // Only for this run. The build settings and the manifest of every other build stay as they are.
    hooks: {
      "build:manifestGenerated": (_, manifest) => {
        const { content_security_policy: policy } = manifest;
        if (typeof policy !== "object" || !policy.extension_pages) throw new Error("No policy");
        policy.extension_pages = developmentPolicy(policy.extension_pages, server.origin);
        // The made-up OpenAI answers without Chrome's question for access.
        manifest.host_permissions = [MOCK_HOST];
      },
      // Also after a restart, which a change of `wxt.config.ts` causes.
      "server:started": () => {
        for (const remove of removers) remove();
      },
    },
  });
  await server.start();
  return { origin: server.origin, stop: () => server.stop() };
}

/** @param {string} devServer @returns {Promise<Running>} */
async function startDemo(devServer) {
  /** @type {{ module: typeof import("../tests/e2e/support/demo") }} */
  const { module } = await runnerImport(`${ROOT}tests/e2e/support/demo.ts`, {
    configFile: false,
    root: ROOT,
    logLevel: "error",
    resolve: { alias: { "@": `${ROOT}src` } },
  });
  const isHeadless = process.argv.includes("--headless");
  const running = await module.startDemo({ devServer, isHeadless });
  console.log("Luddy runs with made-up data. Click its toolbar button to open the side panel.");
  console.log("Close the browser or press Ctrl+C to stop.");
  return running;
}

async function main() {
  const signal = stopRequest(process);
  let origin = "";
  await runDev(
    [
      async () => {
        const extension = await startExtension();
        ({ origin } = extension);
        return extension;
      },
      () => startDemo(origin),
    ],
    signal,
  );
  console.log("Everything is stopped.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
