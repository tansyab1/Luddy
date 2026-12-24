/** J2: a reply goes to the comment that the user means. The markup is an assumption (open risk C1). */
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { cardIn, openLinkedIn } from "./support/in-page";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const button = (page: Page, name: string) =>
  cardIn(page).getByRole("button", { name, exact: true });
const openReply = (page: Page) =>
  page.getByRole("button", { name: "Luddy: open for this reply" }).first().click();

test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer });
});

test("names the comment, sends it as the target, and inserts into the reply box (AC-010a)", async ({
  readyExtension,
  context,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "comments");
  await openReply(page);
  await expect(cardIn(page).getByRole("heading", { name: "Reply to this comment" })).toBeFocused();
  await expect(cardIn(page).getByText("Replying to: “Second comment.”")).toBeVisible();
  await button(page, "Draft replies").click();
  await button(page, "Insert").click();
  await expect(page.getByRole("textbox", { name: "Add a reply" })).toHaveText(DRAFTS.insight);
  await expect(page.getByRole("textbox", { name: "Add a comment" })).toHaveText("");
  const sent = JSON.stringify(provider.requests()[0]?.body);
  expect(sent).toContain("Second comment.");
  expect(sent).toContain("A post with a thread.");
});

test("when nobody can tell, the user selects the comment (AC-010b)", async ({
  readyExtension,
  context,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "unclear-threads");
  await openReply(page);
  await expect(cardIn(page).getByText(/Which comment are you answering/)).toBeVisible();
  await expect(button(page, "Draft replies")).toHaveCount(0);
  await button(page, "Use selection").click();
  await expect(cardIn(page).getByText(/No text is selected/)).toBeVisible();

  await page.getByText("Or this one?").selectText();
  await button(page, "Use selection").click();
  await expect(cardIn(page).getByText("Replying to: “Or this one?”")).toBeVisible();
  await expect(
    cardIn(page).getByText("Selected text is sent as it is, including any names."),
  ).toBeVisible();
  expect(provider.requests()).toEqual([]);
  await button(page, "Draft replies").click();
  await expect(cardIn(page).getByRole("textbox", { name: "Draft: Add insight" })).toBeVisible();
  expect(JSON.stringify(provider.requests()[0]?.body)).toContain("Or this one?");
});

test("one box for a thread: a draft for one comment never goes to another one (M4 of the review)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "unclear-threads");
  const post = page.getByRole("article").filter({ hasText: "Nothing is marked" }).first();
  /** As the page does it when the user presses Reply at another comment: the box stays where it is. */
  const answer = (id: 13 | 14) =>
    post.evaluate((element, wanted) => {
      for (const button of element.querySelectorAll("article button")) {
        if (button.textContent.trim() !== "Reply") continue;
        const own = button.closest("article")?.getAttribute("data-id");
        button.setAttribute("aria-expanded", String(own?.endsWith(`,${wanted})`)));
      }
    }, id);
  const open = () => post.getByRole("button", { name: /^Luddy[:,]/ }).last();
  const box = post.getByRole("textbox", { name: "Add a reply" });

  await answer(14);
  await open().click();
  await expect(cardIn(page).getByText("Replying to: “Or me?”")).toBeVisible();
  await button(page, "Draft replies").click();
  await button(page, "Insert").scrollIntoViewIfNeeded();
  const place = await button(page, "Insert").boundingBox();
  if (!place) throw new Error("No button to insert");
  // The change comes while the button is held. A whole click after it could be too late: Luddy takes
  // the card away, and the click opens the link that was below it.
  await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
  await page.mouse.down();
  await answer(13);
  await page.mouse.up();
  await expect(cardIn(page)).toHaveCount(0);
  await expect(box).toHaveText("");

  await open().click();
  await expect(cardIn(page).getByText("Replying to: “Is it me?”")).toBeVisible();
  await expect(button(page, "Insert")).toHaveCount(0);

  await answer(14);
  await expect(cardIn(page)).toHaveCount(0);
  await open().click();
  await button(page, "Insert").click();
  await expect(box).toHaveText(DRAFTS.insight);
});
