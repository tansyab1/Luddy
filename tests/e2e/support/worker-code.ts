/**
 * Runs Luddy's own storage code inside the real worker, so that a test can store something before a
 * screen for it exists. The extension under test is not changed: the code comes with the call.
 */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { createBundle } from "./bundle";
import type * as entry from "./worker-code-entry";

export type WorkerCode = typeof entry;

let bundle: Promise<string> | undefined;

export async function loadWorkerCode(worker: Worker): Promise<void> {
  bundle ??= createBundle("./worker-code-entry.ts", "luddyTestCode");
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
