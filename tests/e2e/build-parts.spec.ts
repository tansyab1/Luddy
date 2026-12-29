/**
 * R-030 on real production builds: without a search service, without Gemini, without in-page mode,
 * and without all three, which is what the first release is to hold.
 */
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { extname, join } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { keepFolder, startWithWorker } from "./support/browser-start";
import { copyWithAccess, extensionFolder, launch, untilActivated } from "./support/fixtures";
import { startGuard } from "./support/guard";
import { expect, test } from "./support/part-builds";
import { expectFitAndAccessible, installTab, openPanelPage, PAGE_WIDTHS } from "./support/screens";
import { agree } from "./support/set-up";
import { ANSWER, button } from "./support/states";
import { ANALYSIS } from "../mock-provider/answers";

const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");
const AGREE = "I am 18 or older and I agree";
const CLAIMS_ONLY = "Luddy lists claims but does not check them.";
const ONLY_PANEL = "This version of Luddy works in the side panel only.";
const FOUR_PROVIDERS = ["OpenAI", "Anthropic", "OpenAI-compatible", "Ollama"];
const TEXT_FILES = new Set([".js", ".json", ".html", ".css"]);

const SEARCH_SIGNS = /Tavily|tavily\.com|search_depth|include_answer/;
const GEMINI_SIGNS = /generativelanguage|googleapis|x-goog-api-key/;
const IN_PAGE_SIGNS =
  /registerContentScripts|In LinkedIn's page|In-page mode is paused|Research this post/;

const radios = (page: Page) => page.getByRole("radio");
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const verdicts = (page: Page) => page.getByRole("heading", { level: 4 });

const filesOf = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name));
const holding = (folder: string, signs: RegExp) =>
  filesOf(folder).filter(
    (file) => TEXT_FILES.has(extname(file)) && signs.test(readFileSync(file, "utf8")),
  );
const inPageScripts = (folder: string) =>
  filesOf(folder).filter((file) => /(trigger|card|font)\.js$/.test(file));

async function openApp(context: BrowserContext, extensionId: string, route: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html#/${route}`);
  await expect(h1(page)).toBeVisible();
  return page;
}

async function research(context: BrowserContext, extensionId: string): Promise<Page> {
  const panel = await openPanelPage(context, extensionId);
  await panel.getByRole("tab", { name: "Research" }).click();
  await panel.getByLabel("Post text").fill(POST);
  await button(panel, "Research this text").click();
  return panel;
}

async function expectClaimsOnly(panel: Page): Promise<void> {
  await expect(verdicts(panel)).toHaveText(["Claim 1: Not verified", "Claim 2: Not verified"]);
  await expect(panel.getByText("No web search: claims only.").first()).toBeVisible();
  await expect(button(panel, "Add a search source")).toHaveCount(0);
  await expect(button(panel, "Switch provider")).toBeVisible();
}

test.use({ isAccessGiven: true });
test.beforeEach(({ provider }) => {
  provider.use(ANSWER);
});

test("what a package holds can be found by its signs", ({ partFolders }) => {
  const [noGemini, noPage, first] = [
    partFolders["without Gemini"],
    partFolders["without in-page mode"],
    partFolders["first release"],
  ];
  const noSearch = extensionFolder("production");

  expect(holding(noGemini, GEMINI_SIGNS)).toEqual([]);
  expect(holding(noGemini, SEARCH_SIGNS)).not.toEqual([]);
  expect(inPageScripts(noGemini).length).toBeGreaterThan(1);

  expect(holding(noPage, IN_PAGE_SIGNS)).toEqual([]);
  expect(inPageScripts(noPage)).toEqual([]);
  expect(holding(noPage, SEARCH_SIGNS)).not.toEqual([]);
  expect(holding(noPage, GEMINI_SIGNS)).not.toEqual([]);

  expect(holding(noSearch, SEARCH_SIGNS)).toEqual([]);
  expect(holding(noSearch, GEMINI_SIGNS)).not.toEqual([]);
  expect(holding(noSearch, IN_PAGE_SIGNS)).not.toEqual([]);

  for (const signs of [SEARCH_SIGNS, GEMINI_SIGNS, IN_PAGE_SIGNS]) {
    expect(holding(first, signs)).toEqual([]);
  }
  expect(inPageScripts(first)).toEqual([]);
});

test.describe("without a search service", () => {
  test.use({ buildMode: "production" });

  test("ST1, ST2 and ST5 are complete without it (AC-030a)", async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension({ mode: "side-panel", provider: "gemini" });
    const providers = await openApp(context, extensionId, "providers");
    await button(providers, "Add a provider").click();
    const setup = await openApp(context, extensionId, "connect");
    for (const [page, name] of [
      [setup, "Google Gemini"],
      [providers, "OpenAI-compatible"],
      [providers, "Ollama"],
    ] as const) {
      const option = page.getByRole("radio", { name, exact: true });
      await expect(option, name).toHaveAccessibleDescription(new RegExp(CLAIMS_ONLY));
    }

    const search = await openApp(context, extensionId, "search");
    await expect(radios(search)).toHaveCount(2);
    await expect(search.locator("input[type=password]")).toHaveCount(0);

    const data = await openApp(context, extensionId, "data");
    await expect(data.getByText("Google Gemini key").first()).toBeVisible();
    await expect(data.getByText("Search key")).toHaveCount(0);
    for (const page of [providers, setup, search, data]) {
      await expect(page.locator("body")).not.toContainText(/tavily/i);
    }
  });

  for (const provider of ["gemini", "compatible", "ollama"] as const) {
    test(`SP2 with ${provider} lists claims, and leads to ST1 (AC-030a)`, async ({
      context,
      extensionId,
      readyExtension,
    }) => {
      await readyExtension({ mode: "side-panel", provider });
      const panel = await research(context, extensionId);
      await expectClaimsOnly(panel);

      const opened = context.waitForEvent("page");
      await button(panel, "Switch provider").click();
      await expect(h1(await opened)).toHaveText("AI providers");
    });
  }
});

test.describe("without Gemini", () => {
  test.use({ part: "without Gemini" });

  test("OB3 and ST1 offer four providers (AC-030c)", async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension({ mode: "side-panel", provider: "openai" });
    const setup = await openApp(context, extensionId, "connect");
    await expect(setup.getByRole("radio", { name: "OpenAI", exact: true })).toBeVisible();
    for (const name of FOUR_PROVIDERS) {
      await expect(setup.getByRole("radio", { name, exact: true }), name).toHaveCount(1);
    }
    const settings = await openApp(context, extensionId, "providers");
    await expect(settings.getByRole("listitem", { name: "OpenAI", exact: true })).toBeVisible();
    await button(settings, "Add a provider").click();
    for (const name of FOUR_PROVIDERS.slice(1)) {
      await expect(settings.getByRole("radio", { name, exact: true }), name).toHaveCount(1);
    }
    for (const page of [setup, settings]) {
      await expect(page.locator("body")).not.toContainText(/gemini/i);
    }
  });
});

test.describe("without in-page mode", () => {
  test.use({ part: "without in-page mode" });

  test("OB2 and ST4 offer the side panel only, ST2 still all sources (RS-21)", async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension({ mode: "side-panel", provider: "openai" });
    const appearance = await openApp(context, extensionId, "appearance");
    await expect(radios(appearance)).toHaveCount(1);
    await expect(appearance.getByText(ONLY_PANEL)).toBeVisible();

    const search = await openApp(context, extensionId, "search");
    await expect(radios(search)).toHaveCount(3);
    await expect(search.getByRole("radio", { name: "Tavily, with your own key" })).toBeVisible();
  });
});

test.describe("the first release", () => {
  test.use({ part: "first release" });

  test("the setup from the install: one place to appear, four providers", async ({
    context,
    extensionId,
    worker,
  }) => {
    const page = await installTab(context);
    await button(page, AGREE).click();

    await expect(h1(page)).toHaveText("Where should Luddy appear?");
    await expect(radios(page)).toHaveCount(1);
    await expect(radios(page)).not.toBeChecked();
    await expect(page.getByText(ONLY_PANEL)).toBeVisible();
    await button(page, "Continue").click();
    await expect(page.getByText("Choose where Luddy should appear.")).toBeVisible();
    await page.getByRole("radio", { name: "Side panel only" }).check();
    await button(page, "Continue").click();

    await expect(h1(page)).toHaveText("Connect an AI");
    for (const name of FOUR_PROVIDERS) {
      await expect(page.getByRole("radio", { name, exact: true }), name).toHaveCount(1);
    }
    await expect(page.locator("body")).not.toContainText(/gemini/i);
    const registered = () => chrome.scripting.getRegisteredContentScripts();
    expect(await worker.evaluate(registered)).toEqual([]);
    await openPanelPage(context, extensionId);
  });

  test("OpenAI checks claims with its own search (AC-030b)", async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension({ mode: "side-panel", provider: "openai", search: "native" });
    const panel = await research(context, extensionId);
    await button(panel, "Search and check").click();

    await expect(verdicts(panel)).toHaveText(["Claim 1: Supported", "Claim 2: Supported"]);
  });

  test("Ollama lists claims only", async ({ context, extensionId, readyExtension }) => {
    await readyExtension({ mode: "side-panel", provider: "ollama" });
    await expectClaimsOnly(await research(context, extensionId));
  });

  test("no screen names a part that is not there", async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension({ mode: "side-panel", provider: "openai", search: "native" });
    const routes = ["mode", "connect", "finish", "providers", "search", "voice", "appearance"];
    const pages = [openPanelPage(context, extensionId)];
    for (const route of [...routes, "data"]) pages.push(openApp(context, extensionId, route));
    for (const page of await Promise.all(pages)) {
      await expect(page.locator("body")).not.toContainText(
        /tavily|gemini|in LinkedIn's page|in-page|comment box/i,
      );
    }
  });

  test("OB2 and ST2 fit and are accessible", async ({ context, extensionId, readyExtension }) => {
    await readyExtension({ mode: "side-panel", provider: "ollama" });
    for (const route of ["mode", "search"]) {
      const page = await openApp(context, extensionId, route);
      await expectFitAndAccessible(page, PAGE_WIDTHS, route);
    }
  });
});

type Updated = Readonly<{ context: BrowserContext; panel: Page }>;
const updating = test.extend<{ updated: Updated }>({
  /** A Luddy with every part and with choices of it, after its update to the first release. */
  updated: async (
    {
      context,
      extensionId,
      profile,
      partFolders,
      linkedin,
      provider,
      launchOptions,
      channel,
      readyExtension,
    },
    use,
  ) => {
    await readyExtension({ mode: "in-page", provider: "gemini", search: "tavily" });
    await context.close();
    provider.clear();
    // Other files in the same folder: the ID and the data stay, as in an update from the store. Then
    // Chrome installs the new worker too. For a folder it would go on with its copy of the old one.
    const extension = `${profile}-extension`;
    rmSync(extension, { recursive: true, force: true });
    copyWithAccess(partFolders["first release"], extension, "99.0.0");
    rmSync(join(profile, "Default/Service Worker"), { recursive: true });
    const servers = { linkedin, provider };
    // Another start on the used profile would be no update any more.
    const kept = keepFolder(profile);
    const started = await startWithWorker({
      launch: () => launch({ profile, extension, servers, launchOptions, channel }),
      extension,
      beforeNext: kept.restore,
    }).finally(kept.forget);
    try {
      const worker = await untilActivated(started.worker);
      const guard = await startGuard({ context: started.context, worker, linkedin, provider });
      // The new build has another text for the consent, so the old one does not count (R-016).
      const app = await openApp(started.context, extensionId, "");
      await expect(h1(app)).toHaveText("Before you start");
      await agree(app);
      await app.close();
      const panel = await openPanelPage(started.context, extensionId);
      await use({ context: started.context, panel });
      expect(provider.requests()).toEqual([]);
      expect(guard.take()).toEqual([]);
    } finally {
      await started.context.close();
    }
  },
});

updating.describe("choices that the new build does not have (AC-030d)", () => {
  updating("are asked again, and none is made for the user", async ({ updated, extensionId }) => {
    const { context, panel } = updated;
    const health = await panel.evaluate(() =>
      chrome.runtime.sendMessage<object, unknown>({ v: 1, type: "worker.health" }),
    );
    const parts = { searchServices: [], gemini: false, inPage: false };
    expect(health).toMatchObject({ data: { version: "99.0.0", parts, storage: "ok" } });
    await expect(panel.getByRole("heading", { name: "Choose where Luddy appears." })).toBeVisible();

    const page = await openApp(context, extensionId, "mode");
    await expect(radios(page)).toHaveCount(1);
    await expect(radios(page)).not.toBeChecked();
  });

  updating("lead from the place to the AI, in the panel too", async ({ updated, extensionId }) => {
    const { context, panel } = updated;
    const page = await openApp(context, extensionId, "mode");
    await page.getByRole("radio", { name: "Side panel only" }).check();
    await button(page, "Continue").click();
    await expect(h1(page)).toHaveText("Connect an AI");
    await expect(panel.getByRole("heading", { name: "Connect an AI to start." })).toBeVisible();
  });

  updating("leave two sources for a search", async ({ updated, extensionId }) => {
    const { context, panel } = updated;
    const search = await openApp(context, extensionId, "search");
    // Only a settings page may choose the mode.
    const answer = await search.evaluate(() =>
      chrome.runtime.sendMessage<object, unknown>({ v: 1, type: "mode.set", mode: "side-panel" }),
    );
    expect(answer).toMatchObject({ ok: true });
    await expect(panel.getByRole("heading", { name: "Connect an AI to start." })).toBeVisible();
    await search.reload();
    await expect(radios(search)).toHaveCount(2);
  });
});
