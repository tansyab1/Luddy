/** ST1 and the forms with an address of their own, in the real extension with the mock provider. */
import type { Page } from "@playwright/test";
import { madeUpAnswer } from "../mock-provider/answers";
import { expectFitAndAccessible, PAGE_WIDTHS } from "./support/screens";
import { expect, test } from "./support/setup";

const ANSWER = { kind: "success", content: madeUpAnswer } as const;
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const row = (page: Page, name: string) => page.getByRole("listitem", { name, exact: true });

test("add, switch and remove, with the keyboard", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  provider.use(ANSWER);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html#/providers`);
  await expect(row(page, "OpenAI")).toContainText("Active");
  await expect(row(page, "OpenAI")).toContainText("Saved, ends in wxyz");

  await page.getByRole("button", { name: "Add a provider" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio", { name: "Anthropic" })).toBeFocused();
  await page.getByRole("radio", { name: "Ollama" }).check();
  await page.getByRole("combobox", { name: "Model" }).click();
  await page.getByRole("option").first().click();
  await press(page, "Test connection");
  await expect(page.getByText(/^Connected\./)).toBeVisible();
  await page.getByRole("region", { name: "Ollama" }).getByRole("button", { name: "Close" }).click();
  await expect(row(page, "Ollama")).toContainText("On this device");
  await expect(row(page, "OpenAI")).toContainText("Active");

  await row(page, "Ollama").getByRole("button", { name: "Use this" }).focus();
  await page.keyboard.press("Enter");
  await expect(row(page, "Ollama")).toContainText("Active");
  await expect(row(page, "Ollama").getByRole("heading")).toBeFocused();
  await expect(
    page.getByRole("region", { name: "Your providers" }).getByRole("listitem").first(),
  ).toHaveAccessibleName("Ollama");
  await expect(
    page.getByText("Stays on this device: Ollama, made-up-model:8b.", { exact: true }),
  ).toBeVisible();

  await row(page, "Ollama").getByRole("button", { name: "Remove" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await press(page, "Remove Ollama");
  await expect(row(page, "Ollama")).toHaveCount(0);
  await expect(row(page, "OpenAI").getByRole("heading")).toBeFocused();
  await expect(page.getByText(/^No AI is in use\./)).toBeVisible();

  await row(page, "OpenAI").getByRole("button", { name: "Remove" }).click();
  await press(page, "Remove OpenAI");
  await expect(page.getByRole("button", { name: "Connect an AI" })).toBeFocused();
  const stored = () =>
    page.evaluate(() => chrome.runtime.sendMessage({ v: 1, type: "settings.get" }));
  expect(await stored()).toMatchObject({ data: { providers: [], tried: [] } });
});

test(
  "every state of ST1 and the forms of OB3 fit and are accessible",
  { tag: "@a11y" },
  async ({ context, extensionId, provider, readyExtension }) => {
    test.slow();
    await readyExtension({ mode: "side-panel", provider: null });
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/app.html#/providers`);
    await expect(h1(page)).toHaveText("AI providers");
    await expect(page.getByRole("button", { name: "Connect an AI" })).toBeVisible();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "ST1 empty");

    await page.goto(`chrome-extension://${extensionId}/app.html#/connect`);
    await page.getByRole("radio", { name: "OpenAI-compatible" }).check();
    await page.getByLabel("Base URL").fill("http://192.168.0.5:1234");
    await press(page, "Test connection");
    await expect(page.getByText(/^Plain HTTP works only/)).toBeVisible();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "OB3 wrong address");
    await page.getByRole("radio", { name: "Ollama" }).check();
    await expect(page.getByRole("combobox", { name: "Model" })).toBeVisible();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "OB3 Ollama");
    provider.use({ kind: "error", code: "E12" });
    await page.getByRole("combobox", { name: "Model" }).click();
    await page.getByRole("option").first().click();
    await press(page, "Test connection");
    await press(page, "Show the fix");
    await expect(page.getByRole("heading", { name: "Allow Luddy in Ollama" })).toBeFocused();
    await expect(
      page.getByText(`OLLAMA_ORIGINS=chrome-extension://${extensionId}`, { exact: true }).first(),
    ).toBeVisible();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "OB3 origin fix");

    await readyExtension({ mode: "side-panel", provider: "compatible" });
    await readyExtension({ mode: "side-panel", provider: "openai" });
    await page.goto(`chrome-extension://${extensionId}/app.html#/providers`);
    await expect(row(page, "OpenAI")).toContainText("Active");
    await expectFitAndAccessible(page, PAGE_WIDTHS, "ST1 list");
    await row(page, "OpenAI").getByRole("button", { name: "Edit" }).click();
    await expect(page.getByLabel("API key").and(page.locator("input"))).toBeFocused();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "ST1 edit");
    await row(page, "OpenAI").getByRole("button", { name: "Close" }).first().click();
    await row(page, "OpenAI").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectFitAndAccessible(page, PAGE_WIDTHS, "ST1 question");
  },
);
