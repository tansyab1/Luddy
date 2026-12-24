/** T-061: the card in a real page with layout. The markup is an assumption (open risk C1). */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { settled } from "./support/axe";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { loadPageCode } from "./support/page-code";
import { expect, test } from "./support/setup";

/** Every variable and every font that Luddy's own styles name. Anybody can read them in the build. */
const CSS_NAMES = (() => {
  const file = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const css =
    file("../../src/shared/styles/tokens.in-page.css") +
    file("../../.output/e2e/chrome-mv3/card.js");
  return {
    variables: [...new Set(css.match(/--[a-z][\w-]*/g))],
    fonts: [
      "Luddy Inter",
      "Inter Variable",
      "Inter",
      "ui-sans-serif",
      "system-ui",
      "sans-serif",
      "ui-monospace",
      "monospace",
    ],
  };
})();
function takeOverNames({ variables, fonts }: typeof CSS_NAMES) {
  const own = (name: string) =>
    `@property ${name} { syntax: "*"; inherits: false; initial-value: #000; }`;
  const font = (name: string) =>
    `@font-face { font-family: "${name}"; src: local("DejaVu Sans"), local("Liberation Sans"), local("Noto Sans"); font-weight: 100 900; size-adjust: 300%; }`;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync([...variables.map(own), ...fonts.map(font)].join("\n"));
  document.adoptedStyleSheets = [sheet];
}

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
    [...document.querySelectorAll("body :not([data-luddy=trigger], [data-luddy=card])")].map(
      (one) => {
        const { font, color, backgroundColor, letterSpacing } = getComputedStyle(one);
        return [one.localName, font, color, backgroundColor, letterSpacing].join(" ");
      },
    ),
  );

test("the frame is there within 200 ms, then the card, which adds no font to the page (NFR-2)", async ({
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
      if (!document.querySelector("[data-luddy=card]") || seen.shownAfter !== undefined) return;
      requestAnimationFrame(() => (seen.shownAfter = performance.now() - (seen.clickedAt ?? 0)));
    }).observe(document, { childList: true, subtree: true });
  });
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  const after = await page.evaluate(() => (window as { shownAfter?: number }).shownAfter);
  expect(after).toBeLessThan(FRAME_MAX_MS);

  await expect(cardIn(page).getByRole("button", { name: "Draft" })).toBeVisible();
  // The page could read the name of each font there, and then define one with that name itself.
  expect(await page.evaluate(() => [...document.fonts].map(({ family }) => family))).toEqual([]);
  expect(linkedin.activations()).toEqual([]);
});

const HOSTILE_LOOK = `
  html { font-size: 40px; --primary: red; --card: red; }
  *, [data-luddy=card] { color: red !important; font-family: monospace !important; opacity: .5 !important;
    text-transform: uppercase !important; --card: red !important; }
  [data-luddy=card] { display: inline !important; }
  section, h2 { background: red !important; }`;
const NO_LAYOUT = "* { display: inline !important; }";
/** Every row of the page becomes one line of small text. */
const LOW_ROWS = `* { display: inline !important; padding: 0 !important; border: 0 !important;
  font-size: 10px !important; line-height: 1 !important; }`;
const TRIGGER_HEIGHT_PX = 28;
const setRules = (page: Page, rules: string) =>
  page.evaluate((text) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    document.adoptedStyleSheets = [sheet];
  }, rules);

test("neither look leaks into the other, and the surface is opaque (NR-104)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  await expect(triggersIn(page)).toHaveCount(3);
  // The page tries: every element, the host by name, inherited values, and Luddy's own variables.
  // Its own layout stays for now, because a trigger goes away when its free place does (AC-001c).
  await setRules(page, HOSTILE_LOOK);
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  const hostLook = () => styleOf(page, "[data-luddy=card]", "opacity", "display", "text-transform");
  expect(await hostLook()).toEqual(["1", "block", "none"]);
  await setRules(page, HOSTILE_LOOK + NO_LAYOUT);
  expect(await hostLook()).toEqual(["1", "block", "none"]);
  const [shadow, background, colour, family, size] = await styleOf(
    page,
    "[data-luddy=card] section",
    ...["box-shadow", "background-color", "color", "font-family", "font-size"],
  );
  expect(shadow).not.toBe("none");
  expect(background).toBe("oklch(1 0 0)");
  expect(colour).toBe("oklch(0.18 0.007 325)");
  expect(family).toBe("system-ui, sans-serif");
  expect(size).toBe("14px");

  await page.reload();
  await expect(triggersIn(page)).toHaveCount(3);
  const before = await pageLook(page);
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  expect(await pageLook(page)).toEqual(before);
});

test("triggers go when rules of the page take their place away, and come back with it; the open card stays (AC-001c)", async ({
  readyExtension,
  context,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths");
  await expect(triggersIn(page)).toHaveCount(3);
  await triggersIn(page).first().click();
  await expect(cardIn(page).getByRole("button", { name: "Draft comments" })).toBeVisible();

  await setRules(page, LOW_ROWS);
  await expect(triggersIn(page)).toHaveCount(0);
  // Luddy still knows the three posts. What is gone is a row as high as a trigger.
  await loadPageCode(page);
  const targets = await page.evaluate(() => {
    const { linkedInAdapter: adapter } = luddyPageCode;
    const posts = [...adapter.findPosts()].filter((one) => one !== null);
    return posts
      .flatMap((post) => adapter.findTargets(post))
      .map((target) => {
        const heights = (adapter.findRoom(target, null)?.rows ?? []).map((r) => r.bottom - r.top);
        return { kind: target.kind, height: Math.max(0, ...heights) };
      });
  });
  expect(targets.map(({ kind }) => kind)).toEqual(["post", "post", "post"]);
  for (const { height } of targets) expect(height).toBeLessThan(TRIGGER_HEIGHT_PX);
  await expect(cardIn(page).getByRole("button", { name: "Draft comments" })).toBeVisible();

  await setRules(page, "");
  await expect(triggersIn(page)).toHaveCount(3);
  await expect(triggersIn(page).first()).toHaveAttribute("aria-expanded", "true");
  expect(linkedin.activations()).toEqual([]);
});

test("follows a dark page (design-system §8)", async ({ readyExtension, context }) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "card-widths-dark");
  await triggersIn(page).first().click();
  await expect(cardIn(page)).toBeVisible();
  const [background, scheme] = await styleOf(
    page,
    "[data-luddy=card] section",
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
    await expect(page.locator("[data-luddy=card]")).toHaveCount(1);
    const box = await page.locator("[data-luddy=card]").boundingBox();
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
          const trigger = post.querySelector("[data-luddy=trigger]")?.getBoundingClientRect();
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

/** What a person sees of every part of the open card and of its trigger. */
const lookInside = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-luddy=trigger], [data-luddy=card]")].flatMap(
      ({ shadowRoot }) =>
        [...(shadowRoot?.querySelectorAll("*") ?? [])].map((one) => {
          const look = getComputedStyle(one);
          const { width, height } = one.getBoundingClientRect();
          const values = [...look]
            .filter((name) => !name.startsWith("--"))
            // The names of Luddy's own variables are new at every start.
            .map((name) => `${name}: ${look.getPropertyValue(name).replace(/--l\w{8}-/g, "--")}`);
          return [one.localName, width, height, ...values].join("\n");
        }),
    ),
  );

test("rules that reach into every shadow root change nothing: @property and @font-face (NR-104)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const open = async (isHostile: boolean) => {
    const page = await openLinkedIn({ context }, "card-widths");
    if (isHostile) await page.evaluate(takeOverNames, CSS_NAMES);
    await expect(triggersIn(page)).toHaveCount(3);
    await triggersIn(page).first().click();
    await expect(cardIn(page).getByRole("button", { name: "Draft comments" })).toBeVisible();
    await settled(page);
    const look = await lookInside(page);
    await page.close();
    return look;
  };
  const expected = await open(false);
  expect(expected.length).toBeGreaterThan(20);
  expect(await open(true)).toEqual(expected);
});
