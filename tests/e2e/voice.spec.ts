/** ST3 in the real extension: the states of the voice form. J5 is in `side-panel.spec.ts`. */
import type { Page } from "@playwright/test";
import { expectFitAndAccessible, PAGE_WIDTHS } from "./support/screens";
import { expect, test } from "./support/setup";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const expertise = (page: Page) => page.getByLabel("Expertise");
const save = async (page: Page) => {
  await expertise(page).fill("Supply chain planning");
  await button(page, "Add a sample").click();
  await page.getByLabel("Sample 1").fill("Plans fail in the handover.");
  await button(page, "Save voice").click();
  await expect(page.getByText("Expertise and 1 sample set")).toBeVisible();
};

const STATES: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  empty: (page) => expect(page.getByText(/^No voice set\./)).toBeVisible(),
  "with a text that is too long": async (page) => {
    await expertise(page).fill("a".repeat(5_000));
    await button(page, "Save voice").click();
    await expect(page.getByText(/^This text is too long\./)).toBeVisible();
  },
  saved: save,
  "with the question before clearing": async (page) => {
    await save(page);
    await button(page, "Clear voice").click();
    await expect(page.getByRole("alertdialog", { name: "Clear your voice?" })).toBeVisible();
  },
  "with the question before leaving": async (page) => {
    await expertise(page).fill("Supply chain planning");
    await page.evaluate(() => (window.location.hash = "#/data"));
    await expect(page.getByRole("alertdialog")).toBeVisible();
  },
};
for (const [name, reach] of Object.entries(STATES)) {
  test(
    `ST3 ${name} fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, readyExtension }) => {
      await readyExtension({ mode: "side-panel", provider: "openai" });
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/app.html#/voice`);
      await reach(page);
      await expectFitAndAccessible(page, PAGE_WIDTHS, `ST3 ${name}`);
    },
  );
}
