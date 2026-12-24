/** The last words that the user types are kept, also if the panel closes at once (R-033). */
import type { Page } from "@playwright/test";
import { madeUpAnswer } from "../mock-provider/answers";
import { openPanelPage } from "./support/screens";
import { expect, test } from "./support/setup";

const WORDS = "My last words.";
const draftWith = async (panel: Page) => {
  await panel.getByLabel("Post text").fill("Small teams ship more often.");
  await panel.getByRole("button", { name: "Draft comments", exact: true }).click();
  await expect(panel.getByRole("heading", { level: 3 })).toHaveCount(3);
};
const stored = (page: Page) =>
  page.evaluate(async () => JSON.stringify(await chrome.storage.session.get(null)));

const OLD_CHROME =
  "Chrome 116 drops messages of a page that closes at that moment; the test below covers it";

test("an edit is stored if the page closes right after it", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}, { project }) => {
  test.skip(project.name === "chrome-116", OLD_CHROME);
  provider.use({ kind: "success", content: madeUpAnswer });
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const panel = await openPanelPage(context, extensionId);
  await draftWith(panel);
  await panel.getByRole("textbox", { name: "Draft: Add insight" }).fill(WORDS);
  expect(await stored(app)).not.toContain(WORDS);
  await panel.close({ runBeforeUnload: true });

  await expect.poll(() => stored(app)).toContain(WORDS);
});

test("an edit is stored if the user looks elsewhere and the page then closes", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  provider.use({ kind: "success", content: madeUpAnswer });
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const panel = await openPanelPage(context, extensionId);
  await draftWith(panel);
  // The timer never fires, so only the lost focus can store the edit.
  await panel.evaluate(() => {
    window.setTimeout = (() => 0) as unknown as typeof window.setTimeout;
  });
  await panel.getByRole("textbox", { name: "Draft: Add insight" }).fill(WORDS);
  await panel.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(() => stored(app)).toContain(WORDS);
  await panel.close({ runBeforeUnload: true });

  expect(await stored(app)).toContain(WORDS);
});

test("an edit is stored if Chrome's real side panel closes right after it", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}, { project }) => {
  test.skip(project.name === "chrome-116", OLD_CHROME);
  provider.use({ kind: "success", content: madeUpAnswer });
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  // The drafts are made in a page for the same browser tab, where Playwright can click.
  const before = await stored(app);
  await app.evaluate(async () => {
    const { id } = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: id ?? -1 });
  });
  /** Changes a field of the real panel, or presses a button, as soon as it is there. */
  const inPanel = (step: { field: string; text: string } | { button: string } | "close") =>
    app.evaluate((what) => {
      const panel = chrome.extension
        .getViews()
        .find(({ location }) => location.pathname === "/sidepanel.html");
      if (!panel) return false;
      if (what === "close") {
        panel.close();
        return true;
      }
      const root = panel.document;
      if ("button" in what) {
        const buttons = [...root.querySelectorAll("button")];
        const button = buttons.find(({ textContent }) => textContent === what.button);
        button?.click();
        return button !== undefined;
      }
      const field = root.querySelector<HTMLTextAreaElement>(what.field);
      const value = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
      if (field) value?.set?.call(field, what.text);
      field?.dispatchEvent(new Event("input", { bubbles: true }));
      return field !== null;
    }, step);

  const post = { field: "textarea", text: "Small teams ship more often." };
  await expect.poll(() => inPanel(post)).toBe(true);
  await expect.poll(() => inPanel({ button: "Draft comments" })).toBe(true);
  await expect.poll(() => stored(app)).not.toBe(before);
  const draft = { field: 'textarea[aria-label="Draft: Add insight"]', text: WORDS };
  await expect.poll(() => inPanel(draft)).toBe(true);
  expect(await inPanel("close")).toBe(true);

  await expect.poll(() => stored(app)).toContain(WORDS);
});
