/** After every test: no unexpected request, no page or worker error, no LinkedIn control activated. */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import type { LinkedInFixture } from "../../fixtures/linkedin/server";
import type { MockProvider } from "../../mock-provider/server";
import { isExpected } from "./hosts";

type Watched = Readonly<{
  context: BrowserContext;
  worker: Worker;
  linkedin: LinkedInFixture;
  provider: MockProvider;
}>;

const WORKER_ERROR = "luddy-worker-error ";

/** Playwright reports errors of pages only, so the worker writes its own to its console. */
const reportWorkerErrors = (worker: Worker) =>
  worker.evaluate((prefix) => {
    // eslint-disable-next-line no-console -- The console is the way out of the worker.
    const report = (error: unknown) => console.error(prefix + String(error));
    self.addEventListener("error", (event) => report(event.error));
    self.addEventListener("unhandledrejection", (event) => report(event.reason));
  }, WORKER_ERROR);

export async function startGuard({ context, worker, linkedin, provider }: Watched) {
  let problems: readonly string[] = [];
  const add = (problem: string) => {
    problems = [...problems, problem];
  };
  const watchPage = (page: Page) => {
    page.on("websocket", (socket) => {
      if (!isExpected(socket.url(), provider)) add(`unexpected request: ${socket.url()}`);
    });
  };
  const watchWorker = async (one: Worker) => {
    one.on("console", (message) => {
      const text = message.text();
      if (text.startsWith(WORKER_ERROR)) add(text.replace(WORKER_ERROR, "worker error: "));
    });
    await reportWorkerErrors(one);
  };

  context.on("request", (request) => {
    if (isExpected(request.url(), provider)) return;
    add(`unexpected request: ${request.method()} ${request.url()}`);
  });
  context.on("weberror", (error) => add(`page error: ${error.error().message}`));
  context.pages().forEach(watchPage);
  context.on("page", watchPage);
  await watchWorker(worker);
  // Chrome starts the worker again when it needs it, and that is a new object here.
  context.on("serviceworker", (restarted) => {
    watchWorker(restarted).catch((error: unknown) =>
      add(`cannot watch the worker: ${String(error)}`),
    );
  });

  return {
    /** Empties the list and returns what was in it. */
    take: (): readonly string[] => {
      const found = [...problems, ...linkedin.activations().map((one) => `spy activation: ${one}`)];
      problems = [];
      linkedin.clearActivations();
      return found;
    },
  };
}

export type Guard = Awaited<ReturnType<typeof startGuard>>;
