/** T-061: the card in a real page with layout. The markup is an assumption (open risk C1). */
import type { Page } from "@playwright/test";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const FRAME_MAX_MS = 200;

const styleOf = (page: Page, selector: string, ...names: string[]) =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (element, list) => list.map((name) => getComputedStyle(element).getPropertyValue(name)),
      names,
    );
/** Everything of the page's own that Luddy could change by accident. */
const pageLook = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("body :not(luddy-trigger, luddy-card)")].map((one) => {
      const { font, color, backgroundColor, letterSpacing } = getComputedStyle(one);
      return [one.localName, font, color, backgroundColor, letterSpacing].join(" ");
    }),
  );

test("the frame is there within 200 ms, then the card and its font (NFR-2)", async ({
  readyExtension,
  context,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  await expect(triggersIn(page)).toHaveCount(3);
  await page.evaluate(() => {
    const seen = window as { clickedAt?: number; shownAfter?: number };
    addEventListener("click", ({ timeStamp }) => (seen.clickedAt = timeStamp), true);
    new MutationObserver(() => {
      if (!document.querySelector("luddy-card") || seen.shownAfter !== undefined) return;
      requestAnimationFrame(() => (seen.shownAfter = performance.now() - (seen.clickedAt ?? 0)));
    }).observe(document, { childList: true, subtree: true });
  });
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  const after = await page.evaluate(() => (window as { shownAfter?: number }).shownAfter);
  expect(after).toBeLessThan(FRAME_MAX_MS);

  const loaded = () =>
    page.evaluate(
      () =>
        [...document.fonts].filter(
          ({ family, status }) => family.includes("Luddy Inter") && status === "loaded",
        ).length,
    );
  // One for each part of the font.
  await expect.poll(loaded).toBe(5);
  expect(linkedin.activations()).toEqual([]);
});

test("neither look leaks into the other, and the surface is opaque (NR-104)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  await expect(triggersIn(page)).toHaveCount(3);
  // The page tries: every element, the host by name, inherited values, and Luddy's own variables.
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      html { font-size: 40px; --primary: red; --card: red; }
      *, luddy-card { color: red !important; font-family: monospace !important; opacity: .5 !important;
        display: inline !important; text-transform: uppercase !important; --card: red !important; }
      section, h2 { background: red !important; }`);
    document.adoptedStyleSheets = [sheet];
  });
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  expect(await styleOf(page, "luddy-card", "opacity", "display", "text-transform")).toEqual([
    "1",
    "block",
    "none",
  ]);
  const [shadow, background, colour, family, size] = await styleOf(
    page,
    "luddy-card section",
    ...["box-shadow", "background-color", "color", "font-family", "font-size"],
  );
  expect(shadow).not.toBe("none");
  expect(background).toBe("oklch(1 0 0)");
  expect(colour).toBe("oklch(0.18 0.007 325)");
  expect(family).toMatch(/^"Luddy Inter"/);
  expect(size).toBe("14px");

  await page.reload();
  await expect(triggersIn(page)).toHaveCount(3);
  const before = await pageLook(page);
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  expect(await pageLook(page)).toEqual(before);
});

test("follows a dark page (design-system §8)", async ({ readyExtension, context }) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths-dark");
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  const [background, scheme] = await styleOf(
    page,
    "luddy-card section",
    "background-color",
    "color-scheme",
  );
  expect(scheme).toBe("dark");
  expect(background).not.toBe("oklch(1 0 0)");
});

test("opening brings the focus in, and Esc folds the card and gives it back (AC-028b)", async ({
  readyExtension,
  context,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  const trigger = triggersIn(page).first();
  await expect(trigger).toBeVisible();
  await page.evaluate(() => {
    const seen = ((window as { heard?: string[] }).heard = [] as string[]);
    for (const type of ["keydown", "keyup", "keypress", "input", "focusin"]) {
      document.addEventListener(type, () => seen.push(type));
    }
  });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(cardIn(page).getByRole("heading", { level: 2 })).toBeFocused();
  await page.keyboard.press("j");
  await page.keyboard.press("Tab");
  await expect(cardIn(page).getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cardIn(page)).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => (window as { heard?: string[] }).heard)).toEqual([]);
  expect(linkedin.activations()).toEqual([]);
});

test("as wide as its place: 280, 400 and 560 px (IP2)", async ({ readyExtension, context }) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  for (const [index, width] of [280, 400, 560].entries()) {
    await triggersIn(page).nth(index).click();
    await expect(page.locator("luddy-card")).toHaveCount(1);
    const box = await page.locator("luddy-card").boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(width);
    // Beside the mark there is room for the title from 400 px.
    const [mark, title] = await Promise.all([
      cardIn(page).getByText("Luddy", { exact: true }).boundingBox(),
      cardIn(page).getByRole("heading", { level: 2 }).boundingBox(),
    ]);
    const isBeside = (title?.x ?? 0) > (mark?.x ?? 0) + (mark?.width ?? 0);
    expect(isBeside).toBe(width >= 400);
  }
});

test("what grows above moves the triggers below with their posts (AC-001b)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  for (const name of ["card-widths", "card-widths-rtl"] as const) {
    const page = await openLinkedIn({ context }, name);
    await expect(triggersIn(page)).toHaveCount(3);
    const gaps = () =>
      page.locator("article").evaluateAll((posts) =>
        posts.map((post) => {
          const trigger = post.querySelector("luddy-trigger")?.getBoundingClientRect();
          return trigger && Math.round(trigger.top - post.getBoundingClientRect().top);
        }),
      );
    const before = await gaps();
    // An image that loads late changes no structure, so nothing tells Luddy of it.
    await page.evaluate(() => {
      const [first] = document.querySelectorAll<HTMLElement>("article");
      if (first) first.style.marginTop = "300px";
    });
    expect(await gaps(), name).toEqual(before);
    await triggersIn(page).first().click();
    await expect(cardIn(page).getByRole("button", { name: "Draft comments" })).toBeVisible();
    expect((await gaps()).slice(1), name).toEqual(before.slice(1));
    await page.close();
  }
});
