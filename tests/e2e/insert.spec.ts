/** T-058 in a real editor. Whether LinkedIn's own editor behaves so is not known (open risk C1). */
import type { Page } from "@playwright/test";
import type { InsertMode } from "../../src/features/in-page/domain/page-adapter";
import { HIDDEN_WORDS, PAGES, type PageName } from "../fixtures/linkedin/v1/pages";
import { expect, test } from "./support/fixtures";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import { openPage } from "./support/open-page";
import { loadPageCode } from "./support/page-code";

const DRAFT = "First line, with  two spaces.\n\nالفرق الصغيرة أسرع 🚀👩‍👩‍👧\nLast line ✅";

async function show(page: Page, name: PageName) {
  await openPage(page, `${LINKEDIN_ORIGIN}${PAGES[name].path}`);
  await loadPageCode(page);
}
/** Inserts into the post whose text contains `words`. */
const insert = (page: Page, words: string, text: string, mode: InsertMode, kind = "post") =>
  page.evaluate(
    async ([words, text, mode, kind]) => {
      const { linkedInAdapter: adapter } = luddyPageCode;
      const targets = [...adapter.findPosts()]
        .filter((post) => post?.textContent.includes(words))
        .flatMap((post) => (post ? adapter.findTargets(post) : []));
      const target = targets.find((one) => one.kind === kind);
      if (!target) return "no target";
      return adapter.insert(target, text, mode, adapter.findComposer(target));
    },
    [words, text, mode, kind] as const,
  );
const box = (page: Page, kind: string) => page.locator(`[data-editor="${kind}"]`);
/** Chrome gives each line after the first a block of its own. (`innerText` counts empty ones twice.) */
const lines = (page: Page, kind: string) =>
  box(page, kind).evaluate((one) =>
    one instanceof HTMLTextAreaElement
      ? one.value
      : [...one.childNodes]
          .map((line) => (line.textContent ?? "").replaceAll("\u00a0", " "))
          .join("\n"),
  );

for (const kind of ["plain", "textarea"]) {
  test(`${kind}: line breaks, Arabic and emoji arrive, and nothing is sent (AC-007a, AC-008b)`, async ({
    context,
    linkedin,
  }) => {
    const page = await context.newPage();
    await show(page, "editors");
    const address = page.url();
    const scroll = () => page.evaluate(() => scrollY);
    const before = await scroll();

    expect(await insert(page, `Editor: ${kind}`, DRAFT, "fill")).toEqual({ ok: true });

    expect(await lines(page, kind)).toBe(DRAFT);
    await expect(box(page, kind)).toBeFocused();
    expect(await scroll()).toBe(before);
    expect(page.url()).toBe(address);
    expect(linkedin.activations()).toEqual([]);
  });
}

test("an editor with paragraphs gets one for each line", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "editors");

  expect(await insert(page, "Editor: paragraphs", DRAFT, "fill")).toEqual({ ok: true });

  await expect(box(page, "paragraphs").locator("p")).toHaveText(DRAFT.split("\n"));
});

for (const kind of ["plain", "paragraphs", "textarea"]) {
  test(`${kind}: the editor's own undo and redo work, and the user can go on typing`, async ({
    context,
  }) => {
    const page = await context.newPage();
    await show(page, "editors");
    await insert(page, `Editor: ${kind}`, "One\nTwo", "fill");

    await page.keyboard.type("!");
    expect((await lines(page, kind)).trim()).toMatch(/^One\n+Two!$/);
    const isEmpty = async () => (await lines(page, kind)).trim() === "";
    // Chrome decides how many steps this takes.
    for (let step = 0; step < 6 && !(await isEmpty()); step += 1) {
      await page.keyboard.press("Control+z");
    }
    expect(await isEmpty()).toBe(true);
    await page.keyboard.press("Control+Shift+z");
    expect(await isEmpty()).toBe(false);
  });
}

test("text that is there stays, or is replaced, as the user has chosen", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "open-boxes");
  const words = "Reviews find";
  const filled = page.getByRole("textbox", { name: "Add a comment" }).nth(1);

  expect(await insert(page, words, "Draft", "fill")).toEqual({ ok: false, reason: "has-text" });
  await expect(filled).toHaveText("My own words");
  expect(await insert(page, words, "Draft\nmore", "append")).toEqual({ ok: true });
  expect(await filled.evaluate((one: HTMLElement) => one.innerText.trim())).toBe(
    "My own words\nDraft\nmore",
  );
  expect(await insert(page, words, "Only this", "replace")).toEqual({ ok: true });
  await expect(filled).toHaveText("Only this");
  await page.keyboard.press("Control+z");
  await expect(filled).toContainText("My own words");
  // The box of the other post is never used.
  await expect(page.getByRole("textbox", { name: "Add a comment" }).first()).toHaveText("");
});

test("a reply goes into the reply box only", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "comments");

  expect(await insert(page, "thread", "My reply", "fill", "reply")).toEqual({ ok: true });

  await expect(page.getByRole("textbox", { name: "Add a reply" })).toHaveText("My reply");
  await expect(page.getByRole("textbox", { name: "Add a comment" })).toHaveText("");
});

for (const [kind, reason] of [
  ["reject", "refused"],
  ["change", "changed"],
  ["change-later", "changed"],
] as const) {
  test(`an editor that does "${kind}" is reported (AC-009b)`, async ({ context }) => {
    const page = await context.newPage();
    await show(page, "editors");

    expect(await insert(page, `Editor: ${kind}`, "Three trees here", "fill")).toEqual({
      ok: false,
      reason,
    });
  });
}

test("a box that may belong to a comment or another form gets nothing", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "unclear-boxes");
  const before = await page.content();

  for (const words of ["beside its comment", "no address", "no role", "below the", "A form to"]) {
    expect(await insert(page, words, "x", "fill"), words).toEqual({ ok: false, reason: "unclear" });
  }

  expect(await page.content()).toBe(before);
});

test("words that nobody can see are not read (NR-107)", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "hidden-words");
  const text = await page.evaluate(() => {
    const { linkedInAdapter: adapter } = luddyPageCode;
    const [post] = adapter.findPosts();
    const [target] = post ? adapter.findTargets(post) : [];
    return target ? adapter.readPost(target)?.source.text : null;
  });

  // A hidden block still ends the line, as in the text that Chrome copies.
  expect(text).toMatch(/^You can see this\.\s+And this\.$/);
});

test("a closed box stays closed", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "single-post");
  const before = await page.content();

  expect(await insert(page, "made-up post", "x", "fill")).toEqual({ ok: false, reason: "closed" });

  expect(await page.content()).toBe(before);
});

test("words that the page cuts off are not read (AC-003a)", async ({ context }) => {
  const page = await context.newPage();
  await show(page, "shortened");
  const read = () =>
    page.evaluate(() => {
      const { linkedInAdapter: adapter } = luddyPageCode;
      const [post] = adapter.findPosts();
      const [target] = post ? adapter.findTargets(post) : [];
      return target ? adapter.readPost(target)?.source : null;
    });

  const source = await read();

  expect(source?.isShortened).toBe(true);
  expect(source?.text).toMatch(/^The start is visible\.\nMore words follow here\./);
  expect(source?.text).not.toContain(HIDDEN_WORDS);
  // Two lines of 534 px hold less than half of the text.
  expect(source?.text.length).toBeLessThan(140);
  await expect(page.getByRole("button", { name: "...see more" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});
