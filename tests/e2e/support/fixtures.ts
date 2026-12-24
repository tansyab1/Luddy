/** The shared fixtures. Every end-to-end test of the extension starts from this `test`. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, chromium, expect, type Worker } from "@playwright/test";
import type { BuildMode } from "../../../src/shared/config/build-settings";
import { type LinkedInFixture, startLinkedInServer } from "../../fixtures/linkedin/server";
import { type MockProvider, startMockProvider } from "../../mock-provider/server";
import { createCertificate } from "./certificate";
import { type Guard, startGuard } from "./guard";
import { hostRules } from "./hosts";

type Options = {
  /** Set by the project in `playwright.config.ts`. */
  buildMode: BuildMode;
};
type TestFixtures = {
  linkedin: LinkedInFixture;
  provider: MockProvider;
  worker: Worker;
  extensionId: string;
  /** What went wrong so far. A test that causes a problem on purpose takes it out of the list. */
  guard: Guard;
};
type WorkerFixtures = { certificate: { key: string; cert: string } };

const extensionFolder = (mode: BuildMode) =>
  fileURLToPath(new URL(`../../../.output/${mode}/chrome-mv3`, import.meta.url));

/**
 * Waits until Chrome has installed and activated the worker. In Chrome 116 Playwright hands a worker
 * out before its script has run, and a request made at that moment crashes the worker's process. It
 * does so with an empty extension too. A crash during this wait still fails the test.
 *
 * Luddy has no listener for `install`, so only Chrome decides how long this takes. It has no limit of
 * its own: on a busy machine a browser can need longer than the 5 s of `expect`, and the limit of the
 * test still ends it.
 */
async function untilActivated(worker: Worker): Promise<Worker> {
  const state = () =>
    worker.evaluate(
      () => (globalThis as { serviceWorker?: { state: string } }).serviceWorker?.state,
    );
  await expect.poll(state, { message: "the worker is activated", timeout: 0 }).toBe("activated");
  return worker;
}

export const test = base.extend<TestFixtures & Options, WorkerFixtures>({
  buildMode: ["e2e", { option: true }],

  certificate: [
    async ({}, use) => {
      await use(createCertificate());
    },
    { scope: "worker" },
  ],

  linkedin: async ({ certificate }, use) => {
    const server = await startLinkedInServer(certificate);
    await use(server);
    await server.stop();
  },

  provider: async ({ certificate }, use) => {
    const server = await startMockProvider({ tls: certificate });
    await use(server);
    await server.stop();
  },

  context: async ({ buildMode, linkedin, provider, launchOptions, channel }, use) => {
    const profile = mkdtempSync(join(tmpdir(), "luddy-profile-"));
    const extension = extensionFolder(buildMode);
    const context = await chromium.launchPersistentContext(profile, {
      ...launchOptions,
      ...(channel && { channel }),
      args: [
        ...(launchOptions.args ?? []),
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
        `--host-resolver-rules=${hostRules({ linkedin, provider })}`,
        "--ignore-certificate-errors",
      ],
    });
    try {
      await use(context);
    } finally {
      await context.close();
      rmSync(profile, { recursive: true, force: true });
    }
  },

  worker: async ({ context }, use) => {
    const [running] = context.serviceWorkers();
    await use(await untilActivated(running ?? (await context.waitForEvent("serviceworker"))));
  },

  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },

  guard: [
    async ({ context, worker, linkedin, provider }, use) => {
      const guard = await startGuard({ context, worker, linkedin, provider });
      await use(guard);
      const problems = guard.take();
      if (problems.length > 0) throw new Error(`After the test:\n${problems.join("\n")}`);
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
