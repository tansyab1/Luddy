/** T-059 in a real page with layout. The markup is an assumption (open risk C1). */
import type { Page } from "@playwright/test";
import type { PageName } from "../fixtures/linkedin/v1/pages";
import { settled, violationsOf } from "./support/axe";
import {
  openBare,
  openLinkedIn,
  openWithTrigger,
  overlaps,
  startTrigger,
  textReads,
  triggersIn,
} from "./support/in-page";
import { problemsOf } from "./support/screens";
import { expect, test } from "./support/setup";
import { stopWorker } from "./support/worker-code";

const POST = "Luddy: open for this post";
const REPLY = "Luddy: open for this reply";
const IN_PAGE = { mode: "in-page", provider: "openai" } as const;

/** Where everything of the page stands. Luddy's own elements are left out. */
const layout = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((one) => !one.matches("[data-luddy=trigger]"))
      .map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        return [one.localName, left, top + scrollY, width, height].join(" ");
      }),
  );

test("one trigger for each post and reply box, in free space, and nothing moves (AC-001a, AC-001b)", async ({
  readyExtension,
  context,
  worker,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  for (const [name, posts, replies] of [
    ["open-boxes", 3, 0],
    ["comments", 1, 1],
    ["rtl", 1, 0],
    ["dialog", 2, 0],
  ] satisfies [PageName, number, number][]) {
    const page = await openBare({ context, worker }, name);
    const before = await layout(page);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await startTrigger(worker, page);

    await expect(page.getByRole("button", { name: POST, includeHidden: true }), name).toHaveCount(
      posts,
    );
    await expect(page.getByRole("button", { name: REPLY }), name).toHaveCount(replies);
    expect(await overlaps(page), name).toEqual([]);
    expect(await layout(page), name).toEqual(before);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
    await page.close();
  }
  expect(linkedin.activations()).toEqual([]);
});

test("the full form needs 96 px, and without space there is no trigger (AC-001c)", async ({
  readyExtension,
  context,
  worker,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openWithTrigger({ context, worker }, "containers");
  await expect(triggersIn(page).first()).toBeVisible();
  const sizes = await triggersIn(page).evaluateAll((buttons) =>
    buttons.map((one) => {
      const { width, height } = one.getBoundingClientRect();
      return { width, height };
    }),
  );
  for (const { width, height } of sizes) {
    expect(height).toBe(28);
    expect(width === 28 || (width > 60 && width <= 88), String(width)).toBe(true);
  }
  expect(await overlaps(page)).toEqual([]);

  const full = await openWithTrigger({ context, worker }, "no-space");
  // A post with space comes later, so the test knows that Luddy has looked.
  await full.evaluate(() => {
    const post = document.querySelector("[data-urn]")?.cloneNode(true) as HTMLElement;
    post.id = "with-space";
    for (const one of [post, ...post.querySelectorAll<HTMLElement>("*")]) {
      if (one.childElementCount > 0) one.className = "";
    }
    document.querySelector("main")?.append(post);
  });
  await expect(full.locator("#with-space [data-luddy=trigger]")).toHaveCount(1);
  await expect(full.locator("[data-luddy=trigger]")).toHaveCount(1);
});

for (const name of ["messaging", "message-window", "advertisement"] as const) {
  test(`${name}: private places and advertisements get none (AC-024a)`, async ({
    readyExtension,
    context,
    worker,
  }) => {
    await readyExtension(IN_PAGE);
    const page = await openWithTrigger({ context, worker }, name);
    const expected = name === "message-window" ? 1 : 0;
    // Gives Luddy a reason to look again, and the time that it takes for that.
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          document.body.append(document.createElement("div"));
          setTimeout(() => requestIdleCallback(resolve), 600);
        }),
    );
    await expect(page.locator("[data-luddy=trigger]")).toHaveCount(expected);
    await expect(page.locator("main [data-luddy=trigger]")).toHaveCount(expected);
    expect(await textReads(worker, page)).toEqual([]);
  });
}

test("Chrome starts the trigger in in-page mode only, and a change works in an open tab (AC-002a, AC-017c)", async ({
  readyExtension,
  context,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await expect(triggersIn(page)).toHaveCount(3);
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/appearance`);
  const change = async (name: string) => {
    await app.getByRole("radio", { name }).click();
    await app.getByRole("button", { name: "Save choice" }).click();
    await expect(app.getByRole("status")).toHaveText("Saved.");
  };

  await change("Side panel only");
  await expect(page.locator("[data-luddy=trigger]")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Made-up feed" })).toBeVisible();
  await change("In LinkedIn's page");
  // This page was loaded without the script. Only a reload brings the trigger (OB4).
  await stopWorker(context, app);
  await page.reload();
  await expect(page.locator("[data-luddy=trigger]")).toHaveCount(3);
  expect(await problemsOf(app)).toEqual([]);
});

test("only a real click or key opens, and no text is read before that (NR-104, NR-106)", async ({
  readyExtension,
  context,
  worker,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openWithTrigger({ context, worker }, "open-boxes");
  const trigger = triggersIn(page).first();
  await expect(trigger).toBeVisible();
  await trigger.evaluate((one: HTMLElement) => {
    one.click();
    one.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    one.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  const scroll = await page.evaluate(() => scrollY);
  expect(await textReads(worker, page)).toEqual([]);

  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await trigger.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.press("Space");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  expect(await textReads(worker, page)).not.toEqual([]);
  expect(linkedin.activations()).toEqual([]);
});

test("follows the box as it opens, survives many changes, and a second start replaces the first", async ({
  readyExtension,
  context,
  worker,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openWithTrigger({ context, worker }, "open-boxes");
  await expect(triggersIn(page)).toHaveCount(3);
  await startTrigger(worker, page);
  await page.evaluate(async () => {
    const [first, second] = document.querySelectorAll("main [data-urn]");
    const form = second?.querySelector("form");
    if (form) first?.append(form.cloneNode(true));
    for (let round = 0; round < 60; round += 1) {
      const extra = document.createElement("p");
      document.querySelector("main")?.append(extra);
      await new Promise(requestAnimationFrame);
      extra.remove();
    }
  });
  await expect(page.locator("form + [data-luddy=trigger]")).toHaveCount(3);
  await expect(page.locator("[data-luddy=trigger]")).toHaveCount(3);
  // The next stop of the Tab key after the box and its button.
  await page.locator("main form button[type=submit]").first().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-luddy=trigger]").first()).toBeFocused();
  expect(await overlaps(page)).toEqual([]);
});

test("the look: rules of the page change nothing, and axe finds nothing", async ({
  readyExtension,
  context,
  worker,
}) => {
  await readyExtension(IN_PAGE);
  for (const [name, colour] of [
    ["open-boxes", "light"],
    ["dark", "dark"],
    ["rtl", "light"],
  ] as const) {
    const page = await openBare({ context, worker }, name);
    // The page has a strict policy, so its rules come as a constructed sheet.
    await expect(page.locator("[data-luddy=trigger]")).toHaveCount(0);
    await page.evaluate(() => {
      // An element with the name of Luddy's own variable must not stop it.
      document.querySelector("h1")?.setAttribute("id", "luddyTriggers");
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`
        [data-luddy=trigger] { display: block !important; position: static !important; --primary: lime;
          --background: lime; font-size: 60px !important; opacity: 0.1 !important; }
        * { --input: lime; letter-spacing: 1em; }`);
      document.adoptedStyleSheets = [sheet];
    });
    await startTrigger(worker, page);
    const trigger = triggersIn(page).first();
    await expect(trigger).toBeVisible();
    await settled(page);
    const look = await trigger.evaluate((one) => {
      const { backgroundColor, letterSpacing, height } = getComputedStyle(one);
      return { backgroundColor, letterSpacing, height };
    });
    const lightness = Number(/oklch\(([\d.]+)/.exec(look.backgroundColor)?.[1]);
    expect(lightness > 0.5 ? "light" : "dark", look.backgroundColor).toBe(colour);
    expect(look).toMatchObject({ letterSpacing: "normal", height: "28px" });
    const own = await violationsOf(page, "[data-luddy]");
    expect(own).toEqual([]);
    await page.close();
  }
});

test("in a page that runs from right to left it stands at the left end", async ({
  readyExtension,
  context,
  worker,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openBare({ context, worker }, "rtl");
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  await startTrigger(worker, page);
  const trigger = page.locator("[data-luddy=trigger]");
  await expect(trigger).toBeVisible();

  const [own, form] = [await trigger.boundingBox(), await page.locator("main form").boundingBox()];

  expect((own?.x ?? 0) - (form?.x ?? 0)).toBeLessThan(12);
  expect(await overlaps(page)).toEqual([]);
});
