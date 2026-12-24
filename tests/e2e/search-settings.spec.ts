/** ST2 in the real extension with the mock: the source of searches and the key of a service. */
import type { Page } from "@playwright/test";
import { madeUpAnswer } from "../mock-provider/answers";
import type { MockProvider } from "../mock-provider/server";
import { expectFitAndAccessible, PAGE_WIDTHS } from "./support/screens";
import { expect, MADE_UP_KEY, test } from "./support/setup";

const ANSWER = { kind: "success", content: madeUpAnswer } as const;
const OPENAI = { mode: "side-panel", provider: "openai" } as const;
const NONE = "No search: list claims only";
const SERVICE = "Tavily, with your own key";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const option = (page: Page, name: string) => page.getByRole("radio", { name });
const key = (page: Page) => page.getByLabel("API key").and(page.locator("input"));
const open = (page: Page, extensionId: string) =>
  page.goto(`chrome-extension://${extensionId}/app.html#/search`);
const saveKey = async (page: Page) => {
  await option(page, SERVICE).check();
  await key(page).fill(MADE_UP_KEY);
  await button(page, "Save and test").click();
};

test.beforeEach(({ provider }) => {
  provider.use(ANSWER);
});

test("a key is saved and tested, and asks only for the usage (AC-029a)", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const page = await context.newPage();
  await open(page, extensionId);
  await saveKey(page);

  await expect(page.getByText("Connected. Research now searches with Tavily.")).toBeVisible();
  await expect(option(page, SERVICE)).toBeChecked();
  expect(provider.requests().map(({ method, path }) => `${method} ${path}`)).toEqual([
    "GET /usage",
  ]);
  await expect(page.locator("body")).not.toContainText(MADE_UP_KEY);
});

test("a refused key does not change the source (AC-029b)", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ ...OPENAI, search: "native" });
  provider.use({ kind: "error", code: "E1" });
  const page = await context.newPage();
  await open(page, extensionId);
  await saveKey(page);

  await expect(page.getByRole("alert")).toContainText("Tavily did not accept your key.");
  await page.reload();
  await expect(option(page, "Your AI provider's own search")).toBeChecked();
});

test("removing the key sets the source to none (AC-029c)", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension({ ...OPENAI, search: "tavily" });
  const page = await context.newPage();
  await open(page, extensionId);
  await expect(option(page, SERVICE)).toBeChecked();
  await button(page, "Remove key").press("Enter");
  await expect(button(page, "Cancel")).toBeFocused();
  await button(page, "Remove Tavily key").click();

  await expect(option(page, NONE)).toBeChecked();
});

type State = Readonly<{ page: Page; provider: MockProvider }>;
const STATES: Readonly<Record<string, (state: State) => Promise<void>>> = {
  "with a choice": ({ page }) => expect(option(page, NONE)).toBeVisible(),
  "with the key form": async ({ page }) => {
    await option(page, SERVICE).check();
    await expect(key(page)).toBeVisible();
  },
  "with a refused key": async ({ page, provider }) => {
    provider.use({ kind: "error", code: "E1" });
    await saveKey(page);
    await expect(page.getByRole("alert")).toBeVisible();
  },
  "with a saved key": async ({ page }) => {
    await saveKey(page);
    await expect(page.getByText(/^Connected\./)).toBeVisible();
  },
  "with the question about the key": async ({ page }) => {
    await saveKey(page);
    await button(page, "Remove key").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
  },
};
for (const [name, reach] of Object.entries(STATES)) {
  test(
    `ST2 ${name} fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, provider, readyExtension }) => {
      await readyExtension(OPENAI);
      const page = await context.newPage();
      await open(page, extensionId);
      await reach({ page, provider });
      await expectFitAndAccessible(page, PAGE_WIDTHS, `ST2 ${name}`);
    },
  );
}
