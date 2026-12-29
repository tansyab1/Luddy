/** The shared fixtures. Every end-to-end test of the extension starts from this `test`. */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, chromium, expect, type LaunchOptions, type Worker } from "@playwright/test";
import type { BuildMode } from "../../../src/shared/config/build-settings";
import { type LinkedInFixture, startLinkedInServer } from "../../fixtures/linkedin/server";
import { type MockProvider, startMockProvider } from "../../mock-provider/server";
import { type Started, startWithWorker } from "./browser-start";
import { createCertificate } from "./certificate";
import { type Guard, startGuard } from "./guard";
import { hostRules, LINKEDIN_ORIGIN, OLLAMA_ORIGINS, PROVIDER_ORIGINS } from "./hosts";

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
  /** The folder of the build under test. `build-parts.spec.ts` puts other builds here. */
  builtFolder: string;
  linkedin: LinkedInFixture;
  provider: MockProvider;
  /** The browser together with its worker: the two are found in one step. */
  started: Started;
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

/** An update has another `version` than the build before it. */
export function copyWithAccess(extension: string, folder: string, version?: string): string {
  cpSync(extension, folder, { recursive: true });
  const path = join(folder, "manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8")) as object;
  // Chrome's rights know no port.
  const local = OLLAMA_ORIGINS.map((one) => Object.assign(new URL(one), { port: "" }).origin);
  const origins = [LINKEDIN_ORIGIN, ...PROVIDER_ORIGINS, ...local];
  const host_permissions = origins.map((one) => `${one}/*`);
  writeFileSync(
    path,
    JSON.stringify({ ...manifest, host_permissions, ...(version && { version }) }),
  );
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
export async function untilActivated(worker: Worker): Promise<Worker> {
  const state = () =>
    worker.evaluate(
      () => (globalThis as { serviceWorker?: { state: string } }).serviceWorker?.state,
    );
  await expect.poll(state, { message: "the worker is activated", timeout: 0 }).toBe("activated");
  return worker;
}

type Start = Readonly<{
  profile: string;
  /** The folder of the extension. */
  extension: string;
  servers: Parameters<typeof hostRules>[0];
  launchOptions: LaunchOptions;
  channel: string | undefined;
}>;

/** Starts the browser with Luddy, on a new profile or on one that was used before. */
export const launch = ({ profile, extension, servers, launchOptions, channel }: Start) =>
  chromium.launchPersistentContext(profile, {
    ...launchOptions,
    ...(channel && { channel }),
    args: [
      ...(launchOptions.args ?? []),
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      `--host-resolver-rules=${hostRules(servers)}`,
      "--ignore-certificate-errors",
    ],
  });

export const test = base.extend<TestFixtures & Options, WorkerFixtures>({
  buildMode: ["e2e", { option: true }],
  isAccessGiven: [false, { option: true }],

  builtFolder: async ({ buildMode }, use) => {
    await use(extensionFolder(buildMode));
  },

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

  started: async (
    { builtFolder, isAccessGiven, linkedin, provider, profile, launchOptions, channel },
    use,
  ) => {
    const copy = `${profile}-extension`;
    const extension = isAccessGiven ? copyWithAccess(builtFolder, copy) : builtFolder;
    const servers = { linkedin, provider };
    const started = await startWithWorker({
      launch: () => launch({ profile, extension, servers, launchOptions, channel }),
      extension,
      beforeNext: () => {
        rmSync(profile, { recursive: true, force: true });
        mkdirSync(profile);
      },
    });
    try {
      await use(started);
    } finally {
      await started.context.close();
      rmSync(copy, { recursive: true, force: true });
    }
  },

  context: async ({ started }, use) => {
    await use(started.context);
  },

  worker: async ({ started }, use) => {
    await use(await untilActivated(started.worker));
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
