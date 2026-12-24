/**
 * T-077: pictures of every screen, the card and every component, in both themes (R-028). Pinned
 * Chromium only. A new picture is looked at by a person before it is kept:
 * `pnpm test:visual --update-snapshots`.
 */
import type { Page } from "@playwright/test";
import { settled } from "./support/axe";
import { HAS_IN_PAGE } from "./support/build";
import { test as gallery } from "./support/gallery";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { overflowOf, PAGE_WIDTHS } from "./support/screens";
import { expect, test } from "./support/setup";
import { ANSWER, READY, SCREENS } from "./support/states";

const DIFFERENCE = { maxDiffPixelRatio: 0.01 };
const PANEL_WIDTHS = [320, 400];
const THEMES = ["light", "dark"] as const;
/** ST5 shows when the user agreed and installed. That is today, so each picture would be another. */
const TODAY = /^(You agreed on|Agreed on)? ?[A-Z][a-z]+ \d{1,2}, 20\d\d/;

/** Screens that offer other choices in a build without a part in the page, which is release 1. */
const OF_THIS_BUILD = ["OB2 mode", "ST4 appearance"];
const buildOf = (name: string) =>
  !HAS_IN_PAGE && OF_THIS_BUILD.includes(name) ? `${name} side-panel-build` : name;

test.describe.configure({ mode: "parallel" });

/** Nothing under the mouse, nothing moving, the whole page. */
async function expectPicture(page: Page, name: string): Promise<void> {
  await page.mouse.move(0, 0);
  await settled(page);
  expect.soft(await overflowOf(page), `${name} scrolls sideways`).toBe(0);
  const mask = [page.getByText(TODAY)];
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { ...DIFFERENCE, fullPage: true, mask });
}

for (const [name, { path, setup = READY, reach }] of Object.entries(SCREENS)) {
  test(name, { tag: "@visual" }, async ({ context, extensionId, provider, readyExtension }) => {
    if (setup) await readyExtension(setup);
    provider.use(ANSWER);
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await reach?.({ page, provider });
    const widths = path.startsWith("sidepanel") ? PANEL_WIDTHS : PAGE_WIDTHS;
    for (const colorScheme of THEMES) {
      await page.emulateMedia({ colorScheme });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await expectPicture(page, `${buildOf(name)} ${width} ${colorScheme}`.replaceAll(" ", "-"));
      }
    }
  });
}

for (const theme of THEMES) {
  test(
    `the card at each width of a comment box, ${theme}`,
    { tag: "@visual" },
    async ({ context, provider, readyExtension }) => {
      test.skip(!HAS_IN_PAGE, "This build has no part in the page");
      await readyExtension({ ...READY, mode: "in-page" });
      provider.use(ANSWER);
      // The card follows the theme of LinkedIn's page, not that of the system.
      const page = await openLinkedIn({ context }, `card-widths${theme === "dark" ? "-dark" : ""}`);
      await expect(triggersIn(page)).toHaveCount(3);
      for (const [index, box] of [288, 400, 560].entries()) {
        await triggersIn(page).nth(index).click();
        await cardIn(page).getByRole("button", { name: "Draft comments", exact: true }).click();
        await expect(cardIn(page).getByRole("heading", { level: 3 })).toHaveCount(3);
        for (const width of [1_024, 1_440]) {
          // High enough for the whole card below the bar of the page.
          await page.setViewportSize({ width, height: 1_400 });
          await page.mouse.move(0, 0);
          await settled(page);
          const name = `card-${box}-${width}-${theme}.png`;
          await expect.soft(page.locator("[data-luddy=card]")).toHaveScreenshot(name, DIFFERENCE);
        }
        await page.keyboard.press("Escape");
        await expect(cardIn(page)).toHaveCount(0);
      }
    },
  );
}

for (const colorScheme of THEMES) {
  gallery.describe(`components, ${colorScheme}`, { tag: "@visual" }, () => {
    gallery.use({ colorScheme, viewport: { width: 640, height: 800 } });

    gallery("each component in all its states", async ({ page }) => {
      const groups = await page.locator("[data-gallery]").all();
      expect(groups.length).toBeGreaterThan(20);
      await settled(page);
      for (const one of groups) {
        const name = `component-${await one.getAttribute("data-gallery")}-${colorScheme}.png`;
        await expect.soft(one).toHaveScreenshot(name, DIFFERENCE);
      }
    });

    gallery("an open list and an open dialog", async ({ page }) => {
      await page.getByRole("combobox").first().click();
      await expect(page.getByRole("listbox")).toBeVisible();
      await expect.soft(page).toHaveScreenshot(`open-list-${colorScheme}.png`, DIFFERENCE);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Open the dialog" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await expect.soft(page).toHaveScreenshot(`open-dialog-${colorScheme}.png`, DIFFERENCE);
    });
  });
}
