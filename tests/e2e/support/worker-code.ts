/**
 * Runs Luddy's own storage code inside the real worker, so that a test can store something before a
 * screen for it exists. The extension under test is not changed: the code comes with the call.
 */
import { fileURLToPath } from "node:url";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { build } from "vite";
import type * as entry from "./worker-code-entry";

export type WorkerCode = typeof entry;

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

let bundle: Promise<string> | undefined;

async function createBundle(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": file("../../../src") } },
    build: {
      write: false,
      minify: false,
      lib: { entry: file("./worker-code-entry.ts"), formats: ["iife"], name: "luddyTestCode" },
    },
  });
  const [first] = [result].flat();
  if (!first || !("output" in first)) throw new Error("Vite built nothing");
  return `${first.output[0].code}\nglobalThis.luddyTestCode = luddyTestCode;`;
}

export async function loadWorkerCode(worker: Worker): Promise<void> {
  bundle ??= createBundle();
  await worker.evaluate(await bundle);
}

/**
 * Ends the worker as Chrome does when it is idle. `page` is any page of the extension. The next
 * message starts it again. Playwright keeps the same `Worker`, which then stands for the new one:
 * its variables are gone, and with them the code of `loadWorkerCode` and the guard's error report.
 */
export async function stopWorker(context: BrowserContext, page: Page): Promise<void> {
  const session = await context.newCDPSession(page);
  const stopped = new Promise<void>((resolve) => {
    session.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
      if (versions.some(({ runningStatus }) => runningStatus === "stopped")) resolve();
    });
  });
  await session.send("ServiceWorker.enable");
  await session.send("ServiceWorker.stopAllWorkers");
  await stopped;
  await session.detach();
}
