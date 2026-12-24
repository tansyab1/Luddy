/**
 * A Luddy that is set up, for every end-to-end test that starts after the setup.
 */
import { madeUpAnswer } from "../../mock-provider/answers";
import { test as base } from "./fixtures";
import type { BrowserContext, Request } from "@playwright/test";
import { type BrowserReport, type Setup, setUp } from "./set-up";

type SetupFixtures = {
  /** Sets Luddy up as the user would. The connection test is not in the request log afterwards. */
  readyExtension: (setup: Setup) => Promise<void>;
};

/** The error can reach the test a moment after Luddy's own answer. */
const REPORT_WAIT_MS = 1_000;

/** Collects what the browser says about failed requests of the worker, while `work` runs. */
export async function withReport(
  context: BrowserContext,
  work: (report: BrowserReport) => Promise<void>,
): Promise<void> {
  let failures: readonly string[] = [];
  const add = (request: Request) => {
    if (request.serviceWorker())
      failures = [...failures, request.failure()?.errorText ?? "unknown"];
  };
  const takeFailures: BrowserReport["takeFailures"] = async ({ wait }) => {
    const end = Date.now() + REPORT_WAIT_MS;
    while (wait && failures.length === 0 && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const taken = failures;
    failures = [];
    return taken;
  };
  context.on("requestfailed", add);
  try {
    await work({ takeFailures });
  } finally {
    context.off("requestfailed", add);
  }
}

export const test = base.extend<SetupFixtures>({
  readyExtension: async ({ context, extensionId, provider }, use) => {
    await use(async (setup) => {
      const app = await context.newPage();
      await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
      const answers = { kind: "success", content: madeUpAnswer } as const;
      await provider.during(answers, () =>
        withReport(context, (report) => setUp(app, setup, report)),
      );
      await app.close();
    });
  },
});

export { expect } from "./fixtures";
export { MADE_UP_KEY, type Setup } from "./set-up";
