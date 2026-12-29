/**
 * T-067: J1 and J2 in the page, from the trigger to the box, without the side panel. The markup is an
 * assumption (open risk C1).
 */
import type { Page, Worker } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { HIDDEN_WORDS } from "../fixtures/linkedin/v1/pages";
import { violationsOf } from "./support/axe";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { tabTo } from "./support/keyboard";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const POST = "Luddy: open for this post";
const REPLY = "Luddy: open for this reply";

const button = (page: Page, name: string) =>
  cardIn(page).getByRole("button", { name, exact: true });
const insightIn = (page: Page) => cardIn(page).getByRole("textbox", { name: "Draft: Add insight" });
/** Chrome's own side panels. The journeys in the page need none (AC-008a). */
const openPanels = (worker: Worker) =>
  worker.evaluate(
    async () => (await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] })).length,
  );

test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer });
});

test("J1 with the keyboard only: from the post to a comment in its box (AC-008a, AC-028a)", async ({
  readyExtension,
  context,
  worker,
  linkedin,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await expect(triggersIn(page)).toHaveCount(3);
  await tabTo(page, POST, 1);
  await page.keyboard.press("Enter");
  await expect(button(page, "Draft comments")).toBeVisible();
  await tabTo(page, "Draft comments");
  await page.keyboard.press("Enter");
  await expect(insightIn(page)).toHaveValue(DRAFTS.insight);
  await tabTo(page, "Insert");
  await page.keyboard.press("Space");

  const box = page.getByRole("textbox", { name: "Add a comment" }).first();
  await expect(box).toHaveText(DRAFTS.insight);
  await expect(box).toBeFocused();
  // The user goes on in the box, and posts it with LinkedIn's own button.
  await page.keyboard.type(" Mine.");
  await expect(box).toHaveText(`${DRAFTS.insight} Mine.`);
  expect(provider.requests()).toHaveLength(1);
  expect(await openPanels(worker)).toBe(0);
  expect(linkedin.activations()).toEqual([]);
});

test("J2 with the keyboard only: a reply to the comment that is being answered (R-010, AC-028a)", async ({
  readyExtension,
  context,
  worker,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "comments");
  await expect(triggersIn(page)).toHaveCount(2);
  await tabTo(page, REPLY);
  await page.keyboard.press("Enter");
  await expect(cardIn(page).getByText("Replying to: “Second comment.”")).toBeVisible();
  await tabTo(page, "Draft replies");
  await page.keyboard.press("Enter");
  await expect(insightIn(page)).toHaveValue(DRAFTS.insight);
  await tabTo(page, "Insert");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("textbox", { name: "Add a reply" })).toHaveText(DRAFTS.insight);
  await expect(page.getByRole("textbox", { name: "Add a comment" })).toHaveText("");
  expect(await openPanels(worker)).toBe(0);
  expect(linkedin.activations()).toEqual([]);
});

test("right-to-left text is sent and inserted whole, and the card stays left to right", async ({
  readyExtension,
  context,
  provider,
}) => {
  const draft = "سؤال جيد. 🚀 ما رأيكم في الفرق الكبيرة؟";
  await readyExtension(IN_PAGE);
  provider.use({
    kind: "success",
    content: { ...DRAFTS, insight: draft },
  });
  const page = await openLinkedIn({ context }, "rtl");
  await triggersIn(page).click();
  await button(page, "Draft comments").click();
  await expect(insightIn(page)).toHaveValue(draft);
  const directions = await insightIn(page).evaluate((one) => [
    getComputedStyle(one).direction,
    getComputedStyle(one.closest("section") ?? one).direction,
  ]);
  expect(directions).toEqual(["rtl", "ltr"]);
  await button(page, "Insert").click();
  await expect(page.getByRole("textbox", { name: "أضف تعليقًا" })).toContainText(
    "ما رأيكم في الفرق الكبيرة؟",
  );
  const sent = JSON.stringify(provider.requests()[0]?.body);
  expect(sent).toContain("الفرق الصغيرة تطلق منتجاتها أكثر. 🚀");
});

test("in a dialog that keeps the focus, the card works with the keyboard too", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "dialog");
  const dialog = page.getByRole("dialog", { name: "Post in a dialog" });
  await expect(dialog.getByRole("button", { name: POST })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).focus();
  await tabTo(page, POST);
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("region", { name: "Luddy drafts" })).toBeVisible();
  await tabTo(page, "Draft comments");
  await page.keyboard.press("Enter");
  await expect(insightIn(page)).toHaveValue(DRAFTS.insight);
  await tabTo(page, "Insert");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("textbox", { name: "Add a comment" })).toHaveText(DRAFTS.insight);
});

test("a shortened post: the user opens it with the page's own link and reads it again (AC-004a)", async ({
  readyExtension,
  context,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "shortened");
  await triggersIn(page).click();
  await expect(cardIn(page).getByText(/This post is shortened on the page/)).toBeVisible();
  await expect(page.getByRole("button", { name: "...see more" })).toBeVisible();
  await page.getByRole("button", { name: "...see more" }).click();
  await expect(page.getByRole("button", { name: "...see more" })).toHaveCount(0);
  await button(page, "Read again").click();
  await expect(cardIn(page).getByText(/This post is shortened on the page/)).toHaveCount(0);
  await button(page, "Draft comments").click();
  await expect(insightIn(page)).toBeVisible();
  expect(JSON.stringify(provider.requests()[0]?.body)).toContain(HIDDEN_WORDS);
});

test("axe finds nothing inside the open roots in each state (NR-125)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "comments");
  const problems = () => violationsOf(page, "[data-luddy]");
  await expect(triggersIn(page)).toHaveCount(2);
  expect(await problems(), "triggers").toEqual([]);
  await page.getByRole("button", { name: REPLY }).click();
  await expect(button(page, "Draft replies")).toBeVisible();
  expect(await problems(), "before drafting").toEqual([]);
  await button(page, "Draft replies").click();
  await expect(insightIn(page)).toBeVisible();
  expect(await problems(), "drafts").toEqual([]);
  await page.getByRole("textbox", { name: "Add a reply" }).fill("Mine");
  await button(page, "Insert").click();
  await expect(cardIn(page).getByText("The comment box already has text.")).toBeVisible();
  expect(await problems(), "question").toEqual([]);
});
