/** J1 in the page: read, draft, insert, copy. The markup is an assumption (open risk C1). */
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { violationsOf } from "./support/axe";
import { cardIn, openLinkedIn, openWithTrigger, textReads, triggersIn } from "./support/in-page";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const EMPTY_BOX = 1;
const FILLED_BOX = 2;

const button = (page: Page, name: string) =>
  cardIn(page).getByRole("button", { name, exact: true });
const draftIn = (page: Page, label = "Add insight") =>
  cardIn(page).getByRole("textbox", { name: `Draft: ${label}` });
const boxOf = (page: Page, post: number) =>
  page.getByRole("article").nth(post).getByRole("textbox", { name: "Add a comment" });
const openCard = async (page: Page, post: number) => {
  await triggersIn(page).nth(post).click();
  await expect(button(page, "Draft comments")).toBeVisible();
};
const draftFor = async (page: Page, post: number) => {
  await openCard(page, post);
  await button(page, "Draft comments").click();
  await expect(draftIn(page)).toBeVisible();
};

test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer });
});

test("opening sends nothing; one press sends the text on the screen once (AC-003a, AC-005b)", async ({
  readyExtension,
  context,
  worker,
  provider,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openWithTrigger({ context, worker }, "open-boxes");
  await expect(triggersIn(page)).toHaveCount(3);
  expect(await textReads(worker, page)).toEqual([]);
  await openCard(page, EMPTY_BOX);
  expect(provider.requests()).toEqual([]);

  await button(page, "Draft comments").click();
  await expect(draftIn(page)).toHaveValue(DRAFTS.insight);
  await expect(cardIn(page).getByRole("heading", { level: 2 })).toBeFocused();
  expect(provider.requests()).toHaveLength(1);
  const sent = JSON.stringify(provider.requests()[0]?.body);
  expect(sent).toContain("Small teams ship more often.");
  expect(sent).not.toMatch(/Markername|Fixtureson|Marker headline/);
  expect(linkedin.activations()).toEqual([]);
});

test("inserts into the empty box of this post, and the user goes on there (AC-007a)", async ({
  readyExtension,
  context,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, EMPTY_BOX);
  await button(page, "Insert").click();

  const box = boxOf(page, EMPTY_BOX);
  await expect(box).toHaveText(DRAFTS.insight);
  await expect(box).toBeFocused();
  await expect(
    cardIn(page).getByText("Inserted. Check it, then post it with LinkedIn's button."),
  ).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(box).toHaveText("");
  await button(page, "Show drafts").click();
  await expect(draftIn(page)).toHaveValue(DRAFTS.insight);
  expect(linkedin.activations()).toEqual([]);
});

test("words in the box: asks, Esc leaves all, then adds below them (AC-007b, AC-007c)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, FILLED_BOX);
  await button(page, "Insert").focus();
  await page.keyboard.press("Enter");
  await expect(cardIn(page).getByText("The comment box already has text.")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "Insert")).toBeFocused();
  await expect(boxOf(page, FILLED_BOX)).toHaveText("My own words");

  await button(page, "Insert").click();
  await button(page, "Add after it").click();
  await expect(boxOf(page, FILLED_BOX)).toContainText("My own words");
  await expect(boxOf(page, FILLED_BOX)).toContainText(DRAFTS.insight);
});

test("a closed box stays closed, and Copy works from the page (AC-009a)", async ({
  readyExtension,
  context,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, 0);
  await button(page, "Insert").click();
  await expect(cardIn(page).getByText(/Luddy does not open it for you/)).toBeVisible();
  await button(page, "Copy").click();
  await expect(cardIn(page).getByText("Copied")).toBeVisible();
  await boxOf(page, EMPTY_BOX).focus();
  await page.keyboard.press("Control+v");
  await expect(boxOf(page, EMPTY_BOX)).toHaveText(DRAFTS.insight);
  expect(linkedin.activations()).toEqual([]);
});

test("Esc folds, the trigger says that drafts are kept, and the edit is there again (AC-028d)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, EMPTY_BOX);
  await draftIn(page).fill("My edited words");
  await page.keyboard.press("Escape");
  const kept = page.getByRole("button", { name: "Luddy, drafts kept" });
  await expect(kept).toBeFocused();

  // Another card folds nothing away for good, and its drafts ask before they replace the edit.
  await openCard(page, 0);
  await button(page, "Draft comments").click();
  await expect(cardIn(page).getByText("New drafts will replace your edits.")).toBeVisible();
  await button(page, "Keep editing").click();
  await kept.click();
  await expect(draftIn(page)).toHaveValue("My edited words");
});

test("an edit outlives its post, and never shows up at another one (R-033)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, EMPTY_BOX);
  await draftIn(page).fill("My edited words");
  // The page uses the element for another post, and shows the first one again in a new element.
  await page.evaluate((index) => {
    const post = document.querySelectorAll("article")[index];
    const copy = post?.cloneNode(true) as Element;
    copy.querySelector("luddy-card")?.remove();
    copy.querySelector("luddy-trigger")?.remove();
    post?.setAttribute("data-urn", "urn:li:activity:999");
    document.querySelector("main")?.append(copy);
  }, EMPTY_BOX);
  await expect(page.locator("luddy-card")).toHaveCount(0);
  await openCard(page, EMPTY_BOX);
  await expect(draftIn(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Luddy, drafts kept" }).click();
  await expect(draftIn(page)).toHaveValue("My edited words");
});

test("axe finds nothing in the card, before and with drafts, light and dark", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  for (const name of ["card-widths", "card-widths-dark"] as const) {
    const page = await openLinkedIn({ context }, name);
    await openCard(page, 0);
    const problems = async () =>
      (await violationsOf(page)).filter(({ where }) => where.includes("luddy"));
    expect(await problems(), name).toEqual([]);
    await button(page, "Draft comments").click();
    await expect(draftIn(page)).toBeVisible();
    expect(await problems(), name).toEqual([]);
    await page.close();
  }
});
