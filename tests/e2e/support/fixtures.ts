/** The shared fixtures. Every end-to-end test of the extension starts from this `test`. */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, chromium, expect, type Worker } from "@playwright/test";
import type { BuildMode } from "../../../src/shared/config/build-settings";
import { type LinkedInFixture, startLinkedInServer } from "../../fixtures/linkedin/server";
import { type MockProvider, startMockProvider } from "../../mock-provider/server";
import { createCertificate } from "./certificate";
import { type Guard, startGuard } from "./guard";
import { hostRules, LINKEDIN_ORIGIN, OLLAMA_ORIGIN, PROVIDER_ORIGINS } from "./hosts";

type Options = {
  /** Set by the project in `playwright.config.ts`. */
  buildMode: BuildMode;
  /**
   * The user has given access to LinkedIn and to the providers. Nobody can press "Allow" in Chrome's
   * own window in a test, so the manifest of a copy asks for it at the install. All else is the same.
   */
  isAccessGiven: boolean;
};
type TestFixtures = {
  linkedin: LinkedInFixture;
  provider: MockProvider;
  worker: Worker;
  extensionId: string;
  /** The folder in which Chrome keeps what must outlive it. It is new for each test. */
  profile: string;
  /** What went wrong so far. A test that causes a problem on purpose takes it out of the list. */
  guard: Guard;
};
type WorkerFixtures = { certificate: { key: string; cert: string } };

export const extensionFolder = (mode: BuildMode) =>
  fileURLToPath(new URL(`../../../.output/${mode}/chrome-mv3`, import.meta.url));

export function copyWithAccess(extension: string, folder: string): string {
  cpSync(extension, folder, { recursive: true });
  const path = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8")) as object;
  const { origin } = Object.assign(new URL(OLLAMA_ORIGIN), { port: "" });
  const host_permissions = [LINKEDIN_ORIGIN, ...PROVIDER_ORIGINS, origin].map((one) => `${one}/*`);
  writeFileSync(path, JSON.stringify({ ...manifest, host_permissions }));
  return folder;
}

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
  isAccessGiven: [false, { option: true }],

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

  profile: async ({}, use) => {
    const folder = mkdtempSync(join(tmpdir(), "luddy-profile-"));
    await use(folder);
    rmSync(folder, { recursive: true, force: true });
  },

  context: async (
    { buildMode, isAccessGiven, linkedin, provider, profile, launchOptions, channel },
    use,
  ) => {
    const built = extensionFolder(buildMode);
    const copy = `${profile}-extension`;
    const extension = isAccessGiven ? copyWithAccess(built, copy) : built;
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
      rmSync(copy, { recursive: true, force: true });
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
