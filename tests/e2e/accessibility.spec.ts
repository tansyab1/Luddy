/**
 * T-076: what the accessibility plan asks of every screen (NR-004, R-028). One table of screens and
 * states; for each one axe in both themes and at 320 px, then targets, focus, larger text, forced
 * colours and reduced motion. The specs of each screen look at more states with axe.
 */
import type { Locator, Page } from "@playwright/test";
import { violationsOf } from "./support/axe";
import { HAS_IN_PAGE } from "./support/build";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { expectFitAndAccessible, openPanelPage } from "./support/screens";
import { expect, test } from "./support/setup";
import { ANSWER, button, draft, READY, SCREENS } from "./support/states";
import {
  cutOffAtDoubleSize,
  lostInForcedColors,
  motionLeft,
  smallTargets,
  unseenFocus,
} from "./support/sweep";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

// Each test has a browser of its own, so they need not wait for each other.
test.describe.configure({ mode: "parallel" });

for (const [name, { path, setup = READY, reach }] of Object.entries(SCREENS)) {
  test(
    `${name}: every screen rule of the accessibility plan`,
    { tag: "@a11y" },
    async ({ context, extensionId, provider, readyExtension }) => {
      if (setup) await readyExtension(setup);
      provider.use(ANSWER);
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/${path}`);
      await expect(h1(page)).toBeVisible();
      await reach?.({ page, provider });

      // The skeleton of a request that runs must stand still too.
      expect.soft(await motionLeft(page), "moves with reduced motion").toEqual([]);
      await expectFitAndAccessible(page, [320], name);
      expect.soft(await smallTargets(page), "smaller than 24 px").toEqual([]);
      // The width that the reader has: a window for a page, and the usual width for the side panel.
      await page.setViewportSize({
        width: path.startsWith("sidepanel") ? 400 : 1_024,
        height: 800,
      });
      expect.soft(await cutOffAtDoubleSize(page), "cut off at 200 % text").toEqual([]);
      const { stops, unseen } = await unseenFocus(page);
      const controls = await page.locator("a[href], button, input, textarea").count();
      expect.soft(unseen, "focus that nobody sees").toEqual([]);
      expect.soft(stops, "places that Tab reaches").toBeGreaterThan(controls > 0 ? 0 : -1);
      expect.soft(await lostInForcedColors(page), "gone with forced colours").toEqual([]);
      const { unseen: unseenForced } = await unseenFocus(page);
      expect.soft(unseenForced, "focus that nobody sees with forced colours").toEqual([]);
    },
  );
}

/** How light the middle of an element is on the screen, from 0 to 255. */
const middleOf = async (page: Page, element: Locator) => {
  const picture = (await element.screenshot()).toString("base64");
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (sign) => sign.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
    canvas?.drawImage(image, 0, 0);
    return canvas?.getImageData(image.width / 2, image.height / 2, 1, 1).data[1] ?? 0;
  }, picture);
};

test(
  "a choice is seen with forced colours",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(READY);
    const page = await openPanelPage(context, extensionId);
    await page.emulateMedia({ forcedColors: "active" });
    const chosen = page.getByRole("radio", { name: "A comment", exact: true });
    const other = page.getByRole("radio", { name: "A reply", exact: true });
    await expect(chosen).toBeChecked();

    const [dot, empty] = [await middleOf(page, chosen), await middleOf(page, other)];
    expect(Math.abs(dot - empty)).toBeGreaterThan(128);
  },
);

test("each check sees the fault that it is for", { tag: "@a11y" }, async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await page.setContent(`<style>
      button { outline: none !important; border: 0; background: Canvas; width: 20px; height: 20px }
      p { height: 1rem; overflow: hidden; width: 15rem }
      i { animation: turn 1s infinite; display: block } @keyframes turn { to { rotate: 1turn } }
    </style><button aria-label="Close"></button><p>Some words that need two lines here</p><i>x</i>`);
  expect(await smallTargets(page)).toHaveLength(1);
  expect((await unseenFocus(page)).unseen).toHaveLength(1);
  expect(await cutOffAtDoubleSize(page)).toHaveLength(2);
  expect(await motionLeft(page)).toHaveLength(1);
  expect(await lostInForcedColors(page)).toHaveLength(1);
});

/** Every text that a live region says, in order, from now on. */
const listen = (page: Page) =>
  page.evaluate(() => {
    const said: string[] = [];
    Object.assign(globalThis, { luddySaid: said });
    const regions = () => [...document.querySelectorAll("[role=status], [aria-live=polite]")];
    const before = new Map(regions().map((region) => [region, region.textContent.trim()]));
    const note = () => {
      for (const region of regions()) {
        const text = region.textContent.trim();
        if (text && before.get(region) !== text) said.push(text);
        before.set(region, text);
      }
    };
    new MutationObserver(note).observe(document.body, {
      ...{ subtree: true, childList: true, characterData: true },
    });
  });
const heard = (page: Page) =>
  page.evaluate(() => (globalThis as { luddySaid?: string[] }).luddySaid ?? []);

test(
  "live messages: the region is there before the words, and says each step once",
  { tag: "@a11y" },
  async ({ context, extensionId, provider, readyExtension }) => {
    await readyExtension(READY);
    provider.use(ANSWER);
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(h1(page)).toBeVisible();
    // It is a live region too, and comes a moment after the heading. It is no step of the work.
    await expect(page.getByText(/^Sends to OpenAI, /)).toBeVisible();
    // Screen readers say nothing about a region that comes together with its text.
    expect(await page.locator("[role=status], [aria-live=polite]").count()).toBeGreaterThan(0);
    await listen(page);
    await draft({ page, provider });
    await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
    await button(page, "Copy").click();
    await expect
      .poll(() => heard(page))
      .toEqual([
        expect.stringMatching(/^Writing three drafts/),
        expect.stringMatching(/^Three drafts are ready/),
        expect.stringMatching(/^Copied/),
      ]);
  },
);

test.describe("in LinkedIn's page", { tag: "@a11y" }, () => {
  test.skip(!HAS_IN_PAGE, "This build has no part in the page");

  for (const theme of ["light", "dark"] as const) {
    test(`IP1 and IP2 in a ${theme} page: axe and targets, at each width of a comment box`, async ({
      context,
      provider,
      readyExtension,
    }) => {
      await readyExtension({ ...READY, mode: "in-page" });
      provider.use(ANSWER);
      // The card follows the theme of LinkedIn's page, not that of the system.
      const page = await openLinkedIn({ context }, `card-widths${theme === "dark" ? "-dark" : ""}`);
      await expect(triggersIn(page)).toHaveCount(3);
      expect(await smallTargets(page, { within: "[data-luddy=trigger]" })).toEqual([]);
      for (const index of [0, 1, 2]) {
        await triggersIn(page).nth(index).click();
        await cardIn(page).getByRole("button", { name: "Draft comments", exact: true }).click();
        await expect(cardIn(page).getByRole("heading", { level: 3 })).toHaveCount(3);
        const card = page.locator("[data-luddy=card]");
        await expect(card).toHaveCSS("color-scheme", theme);
        const found = await violationsOf(page, "[data-luddy=card]");
        expect.soft(found, `width ${index}`).toEqual([]);
        expect.soft(await smallTargets(page, { within: "[data-luddy=card]" })).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(cardIn(page)).toHaveCount(0);
      }
    });
  }
});
