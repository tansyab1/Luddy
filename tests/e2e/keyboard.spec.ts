/**
 * T-076: the five journeys without a mouse (NR-004, accessibility plan §3). Only keys are used: a
 * control that Tab does not reach, or a focus that gets lost on the way, ends the test.
 */
import type { Page } from "@playwright/test";
import { ANALYSIS, DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import { HAS_IN_PAGE } from "./support/build";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { pressOn, tabTo, tabUntil } from "./support/keyboard";
import { installTab, openPanelPage } from "./support/screens";
import { expect, MADE_UP_KEY, test } from "./support/setup";

const READY = { mode: "side-panel", provider: "openai", search: "native" } as const;
const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");
const SOURCE = { url: "https://news.example/a", title: "A page", date: "2025-04-30" };

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { name });
/** Arrows move the focus between choices, and Space selects. */
const choose = async (page: Page, wanted: string) => {
  // With nothing selected, Tab reaches the first choice.
  const selected = page.getByRole("radio", { checked: true });
  const isSelected = (await selected.count()) > 0;
  await tabUntil(page, isSelected ? selected.first() : page.getByRole("radio").first());
  const target = page.getByRole("radio", { name: wanted, exact: true });
  for (let step = 0; step < 8; step += 1) {
    if (await target.evaluate((one) => one === document.activeElement)) break;
    await page.keyboard.press("ArrowDown");
  }
  await expect(target).toBeFocused();
  await page.keyboard.press("Space");
  await expect(target).toBeChecked();
};

test.describe.configure({ mode: "parallel" });
test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer, sources: [SOURCE] });
});

test(
  "J1 in the side panel: draft, edit, copy",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(READY);
    const panel = await openPanelPage(context, extensionId);
    await expect(h1(panel)).toBeVisible();
    await tabTo(panel, "Post text");
    await panel.keyboard.insertText(POST);
    await pressOn(panel, "Draft comments");
    await expect(heading(panel, /^Drafts for/)).toBeFocused();
    await tabTo(panel, "Draft: Add insight");
    await panel.keyboard.press("ControlOrMeta+End");
    await panel.keyboard.type(" Mine.");
    await pressOn(panel, "Copy");
    await expect(panel.getByText("Copied. Paste it into LinkedIn's comment box.")).toBeVisible();
    // Pasted where it can be read, because a page may not look into the clipboard.
    await tabTo(panel, "Draft: Add insight");
    await panel.keyboard.press("ControlOrMeta+A");
    await panel.keyboard.press("Delete");
    await expect(panel.getByLabel("Draft: Add insight")).toHaveValue("");
    await panel.keyboard.press("ControlOrMeta+V");
    await expect(panel.getByLabel("Draft: Add insight")).toHaveValue(`${DRAFTS.insight} Mine.`);
  },
);

test(
  "J2 in the side panel: a reply",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(READY);
    const panel = await openPanelPage(context, extensionId);
    await expect(h1(panel)).toBeVisible();
    await choose(panel, "A reply");
    await tabTo(panel, "Post text");
    await panel.keyboard.insertText(POST);
    // The comment is missing, so the focus goes to the field that needs it.
    await pressOn(panel, "Draft replies");
    await expect(panel.locator("textarea[aria-invalid=true]")).toBeFocused();
    await panel.keyboard.insertText("But who checks the numbers?");
    await pressOn(panel, "Draft replies");
    await expect(heading(panel, /^Drafts for “But who checks/)).toBeFocused();
  },
);

test(
  "J3: research, the notice, results and a source",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(READY);
    const panel = await openPanelPage(context, extensionId);
    await expect(h1(panel)).toBeVisible();
    await tabTo(panel, "Draft");
    // Arrows only move the focus. The tab opens with Enter, so nothing changes by accident.
    await panel.keyboard.press("ArrowRight");
    await expect(panel.getByRole("tab", { name: "Research" })).toBeFocused();
    await expect(panel.getByRole("tab", { name: "Draft" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await panel.keyboard.press("Enter");
    await tabTo(panel, "Post text");
    await panel.keyboard.insertText(POST);
    await pressOn(panel, "Research this text");
    await expect(panel.getByText("Before the first search.")).toBeFocused();
    await pressOn(panel, "Search and check");
    await expect(heading(panel, "Summary")).toBeFocused();
    await expect(panel.getByRole("heading", { level: 4 })).toHaveCount(2);
    const link = panel.getByRole("link", { name: /^A page/ }).first();
    for (let step = 0; step < 30; step += 1) {
      if (await link.evaluate((one) => one === document.activeElement)) break;
      await panel.keyboard.press("Tab");
    }
    await expect(link).toBeFocused();
  },
);

test(
  "J4: agree, choose the side panel, connect an AI",
  { tag: "@a11y" },
  async ({ context, provider }) => {
    const page = await installTab(context);
    await pressOn(page, "I am 18 or older and I agree");
    await expect(h1(page)).toHaveText("Where should Luddy appear?");
    await expect(h1(page)).toBeFocused();
    await choose(page, "Side panel only");
    await pressOn(page, "Continue");
    await expect(h1(page)).toHaveText("Connect an AI");
    await expect(h1(page)).toBeFocused();
    await choose(page, "OpenAI");
    const key = page.getByLabel("API key").and(page.locator("input"));
    for (let step = 0; step < 20; step += 1) {
      if (await key.evaluate((one) => one === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(key).toBeFocused();
    await page.keyboard.insertText(MADE_UP_KEY);
    await pressOn(page, "Test connection");
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    await pressOn(page, "Continue");
    await expect(h1(page)).toHaveText("How should drafts sound?");
    await expect(h1(page)).toBeFocused();
    await pressOn(page, "Skip");
    await expect(h1(page)).toHaveText("Luddy is ready.");
    await expect(h1(page)).toBeFocused();
    expect(provider.requests().map(requestName)).toEqual(["connection_test"]);
  },
);

test(
  "J5: voice is saved, then cleared after the question",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(READY);
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/app.html#/voice`);
    const expertise = page.getByLabel("Expertise");
    await expect(expertise).toBeVisible();
    for (let step = 0; step < 40; step += 1) {
      if (await expertise.evaluate((one) => one === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await page.keyboard.insertText("Supply chain planning");
    await pressOn(page, "Save voice");
    await expect(page.getByText("Expertise set")).toBeVisible();
    await pressOn(page, "Clear voice");
    const question = page.getByRole("alertdialog", { name: "Clear your voice?" });
    await expect(question.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(question).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Clear voice", exact: true })).toBeFocused();
  },
);

test.describe("in LinkedIn's page", { tag: "@a11y" }, () => {
  test.skip(!HAS_IN_PAGE, "This build has no part in the page");

  test("J1 at the comment box: open, draft, Esc, and the trigger has the focus", async ({
    context,
    readyExtension,
    linkedin,
  }) => {
    await readyExtension({ ...READY, mode: "in-page" });
    const page = await openLinkedIn({ context }, "open-boxes");
    await expect(triggersIn(page)).toHaveCount(3);
    const name = (await triggersIn(page).first().getAttribute("aria-label")) ?? "";
    await pressOn(page, name);
    await expect(cardIn(page).getByRole("heading", { level: 2 })).toBeFocused();
    await pressOn(page, "Draft comments");
    await expect(cardIn(page).getByRole("heading", { level: 3 })).toHaveCount(3);
    await pressOn(page, "Copy");
    await expect(cardIn(page).getByText(/^Copied/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cardIn(page)).toHaveCount(0);
    await expect(triggersIn(page).first()).toBeFocused();
    expect(linkedin.activations()).toEqual([]);
  });
});
