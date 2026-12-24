/**
 * T-075: a real research job of almost 240 s (NR-003). Chrome stops a worker after 30 s without work
 * and drops a request that takes longer, unless the heartbeat keeps the worker. So nothing may be
 * attached to the worker, and the test first shows that Chrome does stop it when it is idle.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test as base } from "@playwright/test";
import type { BuildMode } from "../../src/shared/config/build-settings";
import { startLinkedInServer } from "../fixtures/linkedin/server";
import { ANALYSIS, madeUpAnswer, requestName } from "../mock-provider/answers";
import { startMockProvider } from "../mock-provider/server";
import { createCertificate } from "./support/certificate";
import { copyWithAccess, extensionFolder } from "./support/fixtures";
import { hostRules } from "./support/hosts";
import { setUp } from "./support/set-up";
import { startUndebugged } from "./support/undebugged";

const SECOND = 1_000;
const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");
const SOURCES = [{ url: "https://news.example/a", title: "A page", date: "2025-04-30" }];
/** Below the 120 s that one request may take. Two of them are almost all that a job may take. */
const SLOW = {
  kind: "slow",
  delayMs: 108 * SECOND,
  content: madeUpAnswer,
  sources: SOURCES,
} as const;
const QUICK = { ...SLOW, kind: "success" } as const;

type Luddy = Awaited<ReturnType<typeof startUndebugged>> & {
  provider: Awaited<ReturnType<typeof startMockProvider>>;
};
/** The usual fixtures would start Playwright's browser, so these start without them. */
const test = base.extend<{ buildMode: BuildMode; luddy: Luddy }>({
  buildMode: ["e2e", { option: true }],
  luddy: async ({ launchOptions, buildMode }, use) => {
    const certificate = createCertificate();
    const linkedin = await startLinkedInServer(certificate);
    const provider = await startMockProvider({ tls: certificate });
    const folder = mkdtempSync(join(tmpdir(), "luddy-extension-"));
    const browser = await startUndebugged({
      program: launchOptions.executablePath ?? chromium.executablePath(),
      extension: copyWithAccess(extensionFolder(buildMode), folder),
      hostRules: hostRules({ linkedin, provider }),
    });
    try {
      await use({ ...browser, provider });
    } finally {
      await browser.stop();
      await Promise.all([linkedin.stop(), provider.stop()]);
      rmSync(folder, { recursive: true, force: true });
    }
  },
});

test.describe.configure({ mode: "parallel", timeout: 420 * SECOND });

async function startResearch({ open, worker, provider }: Luddy) {
  provider.use({ kind: "success", content: madeUpAnswer });
  await setUp(await open("app.html#/data"), {
    ...{ mode: "side-panel", provider: "openai", search: "native" },
  });
  // An idle worker is stopped here, so it is not something in this test that keeps it alive later.
  await expect
    .poll(worker, { message: "Chrome stops the idle worker", timeout: 90 * SECOND })
    .toBeUndefined();

  const before = provider.requests().length;
  provider.use(SLOW);
  const panel = await open("sidepanel.html");
  await panel.press("[role=tab]", "Research");
  await panel.fill("textarea", POST);
  await panel.press("button", "Research this text");
  await panel.press("button", "Search and check");
  const startedAt = Date.now();
  const sent = () => provider.requests().slice(before);
  await expect.poll(() => sent().length, { timeout: 30 * SECOND }).toBe(1);
  // The analysis has come. The first search goes alone (AC-014d), so it is the only one under way.
  await expect.poll(() => sent().length, { timeout: 130 * SECOND }).toBe(2);
  expect(await worker()).toMatchObject({ attached: false });
  return { panel, startedAt, sent };
}

test("a job of 216 s ends with verdicts", { tag: "@nightly" }, async ({ luddy }) => {
  const { panel, startedAt, sent } = await startResearch(luddy);
  luddy.provider.use(QUICK);

  await expect.poll(panel.text, { timeout: 130 * SECOND }).toContain("2 claims: 2 supported");
  expect(Date.now() - startedAt).toBeGreaterThan(2 * SLOW.delayMs);
  expect(await panel.text()).toContain("Claim 1: Supported");
  expect(sent().every(({ end }) => end === "answered")).toBe(true);
  expect(sent().filter((one) => requestName(one) === "comparison")).toHaveLength(2);
});

test("a job that never ends is ended before 240 s", { tag: "@nightly" }, async ({ luddy }) => {
  const { panel, startedAt, sent } = await startResearch(luddy);
  luddy.provider.use({ kind: "never" });

  await expect.poll(panel.text, { timeout: 140 * SECOND }).toContain("Claim 1: Not checked");
  const took = Date.now() - startedAt;
  expect(took).toBeGreaterThan(225 * SECOND);
  expect(took).toBeLessThan(240 * SECOND);
  // What was found is kept, and the connections are closed.
  expect(await panel.text()).toContain("Summary");
  // The comparison of the first claim, and the search for the second one.
  const ends = sent().map(({ end }) => end);
  expect(ends).toEqual(["answered", "answered", "closed-by-client", "closed-by-client"]);
});
