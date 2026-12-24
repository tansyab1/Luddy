/** The components of the design system in a real browser. jsdom has no layout, colour or focus. */
import type { Page } from "@playwright/test";
import { violationsOf } from "./support/axe";
import { expect, group, test } from "./support/gallery";

async function seriousProblems(page: Page): Promise<string[]> {
  return (await violationsOf(page))
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ text }) => text);
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [320, 640]) {
    test.describe(`gallery, ${colorScheme}, ${width} px`, { tag: "@a11y" }, () => {
      test.use({ colorScheme, viewport: { width, height: 720 } });

      test("has no serious accessibility problem and no sideways scrolling", async ({ page }) => {
        expect(await seriousProblems(page)).toEqual([]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });

      test("stays accessible with an open list and an open dialog", async ({ page }) => {
        await group(page, "select").getByRole("combobox").first().click();
        await expect(page.getByRole("listbox")).toBeVisible();
        expect(await seriousProblems(page)).toEqual([]);
        await page.keyboard.press("Escape");

        await page.getByRole("button", { name: "Open while it fails" }).click();
        await expect(page.getByRole("alertdialog")).toBeVisible();
        expect(await seriousProblems(page)).toEqual([]);
      });
    });
  }
}

test("keyboard: a dialog gives the focus back", { tag: "@a11y" }, async ({ page }) => {
  const opener = page.getByRole("button", { name: "Open the dialog" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();

  await page.keyboard.press("Escape");

  await expect(opener).toBeFocused();
});

test("a click on the preview of a closed row opens the row", async ({ page }) => {
  const ledger = group(page, "accordion");
  const row = ledger.getByRole("button", { name: "Ask a question" }).first();
  const preview = ledger.getByText(/^Do small teams/).first();
  await preview.scrollIntoViewIfNeeded();
  const box = await preview.boundingBox();
  expect(box).not.toBeNull();

  // Not `preview.click()`: the row's button lies over the text on purpose.
  await page.mouse.click((box?.x ?? 0) + 5, (box?.y ?? 0) + 5);

  await expect(row).toHaveAttribute("aria-expanded", "true");
});

test("the draft field grows with its text up to 240 px", async ({ page }) => {
  const draft = group(page, "textarea").getByLabel("Draft", { exact: true });
  const height = async () => (await draft.boundingBox())?.height;
  await draft.fill("One line");
  expect(await height()).toBe(96);

  await draft.fill("A line\n".repeat(40));

  await expect.poll(height).toBe(240);
});
