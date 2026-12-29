/** ST1 and the forms with an address of their own, in the real extension with the mock provider. */
import type { Page } from "@playwright/test";
import { madeUpAnswer } from "../mock-provider/answers";
import type { MockProvider } from "../mock-provider/server";
import { expectFitAndAccessible, PAGE_WIDTHS, THEMES } from "./support/screens";
import { expect, type Setup, test } from "./support/setup";

const ANSWER = { kind: "success", content: madeUpAnswer } as const;
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const row = (page: Page, name: string) => page.getByRole("listitem", { name, exact: true });

const openProviders = async (page: Page, extensionId: string) => {
  await page.goto(`chrome-extension://${extensionId}/app.html#/providers`);
  await expect(h1(page)).toHaveText("AI providers");
};
const openForm = (page: Page, extensionId: string) =>
  page.goto(`chrome-extension://${extensionId}/app.html#/connect`);

test("add a provider, with the keyboard", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  provider.use(ANSWER);
  const page = await context.newPage();
  await openProviders(page, extensionId);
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
});

test("switch the provider, with the keyboard", async ({ context, extensionId, readyExtension }) => {
  await readyExtension({ mode: "side-panel", provider: "ollama" });
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const page = await context.newPage();
  await openProviders(page, extensionId);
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
});

test("remove the active provider and then the last one, with the keyboard", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  await readyExtension({ mode: "side-panel", provider: "ollama" });
  const page = await context.newPage();
  await openProviders(page, extensionId);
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

type State = Readonly<{
  page: Page;
  extensionId: string;
  provider: MockProvider;
  connect: (name: NonNullable<Setup["provider"]>) => Promise<void>;
}>;
const withList = async ({ page, extensionId, connect }: State) => {
  await connect("compatible");
  await connect("openai");
  await openProviders(page, extensionId);
  await expect(row(page, "OpenAI")).toContainText("Active");
};
const STATES: Readonly<Record<string, (state: State) => Promise<void>>> = {
  "ST1 empty": async ({ page, extensionId }) => {
    await openProviders(page, extensionId);
    await expect(page.getByRole("button", { name: "Connect an AI" })).toBeVisible();
  },
  "OB3 wrong address": async ({ page, extensionId }) => {
    await openForm(page, extensionId);
    await page.getByRole("radio", { name: "OpenAI-compatible" }).check();
    await page.getByLabel("Base URL").fill("http://192.168.0.5:1234");
    await press(page, "Test connection");
    await expect(page.getByText(/^Plain HTTP works only/)).toBeVisible();
  },
  "OB3 Ollama": async ({ page, extensionId }) => {
    await openForm(page, extensionId);
    await page.getByRole("radio", { name: "Ollama" }).check();
    await expect(page.getByRole("combobox", { name: "Model" })).toBeVisible();
  },
  "OB3 origin fix": async ({ page, extensionId, provider }) => {
    await openForm(page, extensionId);
    await page.getByRole("radio", { name: "Ollama" }).check();
    provider.use({ kind: "error", code: "E12" });
    await page.getByRole("combobox", { name: "Model" }).click();
    await page.getByRole("option").first().click();
    await press(page, "Test connection");
    await press(page, "Show the fix");
    await expect(page.getByRole("heading", { name: "Allow Luddy in Ollama" })).toBeFocused();
    await expect(
      page.getByText(`OLLAMA_ORIGINS=chrome-extension://${extensionId}`, { exact: true }).first(),
    ).toBeVisible();
  },
  "ST1 list": withList,
  "ST1 edit": async (state) => {
    await withList(state);
    await row(state.page, "OpenAI").getByRole("button", { name: "Edit" }).click();
    const key = state.page.getByLabel("API key").and(state.page.locator("input"));
    await expect(key).toBeFocused();
  },
  "ST1 question": async (state) => {
    await withList(state);
    await row(state.page, "OpenAI").getByRole("button", { name: "Remove" }).click();
    await expect(state.page.getByRole("alertdialog")).toBeVisible();
  },
};
/** Every state in both themes. One test each: the way to ST1 takes long on a busy machine. */
const CASES = Object.entries(STATES).flatMap(([name, reach]) =>
  THEMES.map((theme) => ({ name, reach, theme })),
);
for (const { name, reach, theme } of CASES) {
  test(
    `${name} fits and is accessible, ${theme}`,
    { tag: "@a11y" },
    async ({ context, extensionId, provider, readyExtension }) => {
      await readyExtension({ mode: "side-panel", provider: null });
      const page = await context.newPage();
      const connect: State["connect"] = (one) =>
        readyExtension({ mode: "side-panel", provider: one });
      await reach({ page, extensionId, provider, connect });
      await expectFitAndAccessible(page, PAGE_WIDTHS, name, [theme]);
    },
  );
}
