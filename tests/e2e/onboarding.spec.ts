/** OB1 to OB3 and the side panel page, from the install to a connected AI, with the mock provider. */
import type { Page, Worker } from "@playwright/test";
import { expect, test } from "./support/fixtures";
import { installTab, openPanelPage, overflowOf, PANEL_WIDTHS, problemsOf } from "./support/screens";

const KEY = "made-up-words-for-a-test-wxyz";
const AGREE = "I am 18 or older and I agree";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
/** The label also names the button that shows the key. */
const keyField = (page: Page) => page.getByLabel("API key").and(page.locator("input"));
const storedAnywhere = (worker: Worker) =>
  worker.evaluate(async () =>
    JSON.stringify([await chrome.storage.local.get(null), await chrome.storage.session.get(null)]),
  );

test("setup from the install to a connected AI, with the keyboard", async ({
  context,
  worker,
  provider,
  extensionId,
}) => {
  provider.use({ kind: "success", content: { ok: true } });
  const page = await installTab(context);
  const panel = await openPanelPage(context, extensionId);
  await expect(panel.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
  await page.bringToFront();
  await expect(h1(page)).toHaveText("Before you start");

  await page.getByRole("button", { name: AGREE }).focus();
  await page.keyboard.press("Enter");
  await expect(h1(page)).toHaveText("Where should Luddy appear?");
  await expect(h1(page)).toBeFocused();
  await expect(panel.getByRole("heading", { name: "Choose where Luddy appears." })).toBeVisible();

  await page.getByRole("radio", { name: "Side panel only" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  const next = page.getByRole("button", { name: "Continue" });
  if (await next.isVisible()) await next.click();
  await expect(h1(page)).toHaveText("Connect an AI");
  await expect(panel.getByRole("heading", { name: "Connect an AI to start." })).toBeVisible();
  expect(provider.requests()).toEqual([]);

  await page.getByRole("radio", { name: "OpenAI", exact: true }).check();
  await keyField(page).fill(KEY);
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText(/^Connected\. .* replied\.$/)).toBeVisible();
  expect(provider.requests()).toHaveLength(1);
  await expect(keyField(page)).toHaveValue("");
  expect(await storedAnywhere(worker)).not.toContain(KEY);

  // The panel had no reload.
  await expect(panel.getByRole("tab")).toHaveText(["Draft", "Research"]);
  // The first region is the panel's own. The Draft tab has one for its work.
  await expect(panel.getByRole("status").first()).toHaveText("Luddy is ready.");
});

test("OB2 says in words that it is saving, for as long as that takes", async ({ context }) => {
  const page = await installTab(context);
  await page.getByRole("button", { name: AGREE }).click();
  await expect(h1(page)).toHaveText("Where should Luddy appear?");
  // The answer to this one message waits until the test lets it go.
  await page.evaluate(() => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime) as (
      one: object,
    ) => Promise<object>;
    const isLetGo = new Promise((resolve) => addEventListener("let-go", resolve, { once: true }));
    const sendLater = async (one: { type?: string }) => {
      if (one.type === "mode.set") await isLetGo;
      return send(one);
    };
    Object.assign(chrome.runtime, { sendMessage: sendLater });
  });
  await page.getByRole("radio", { name: "Side panel only" }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("status").filter({ hasText: /^Saving$/ })).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("let-go")));
  await expect(h1(page)).toHaveText("Connect an AI");
});

test("both answers have the same size (AC-016a)", async ({ context }) => {
  const page = await installTab(context);
  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const [agree, decline] = await Promise.all(
      ["I am 18 or older and I agree", "Not now"].map((name) =>
        page.getByRole("button", { name, exact: true }).boundingBox(),
      ),
    );
    expect(decline?.width).toBeCloseTo(agree?.width ?? 0, 0);
    expect(decline?.height).toBeCloseTo(agree?.height ?? 0, 0);
  }
});

test("Not now keeps Luddy off, and nothing is sent", async ({ context, provider }) => {
  const page = await installTab(context);
  await page.getByRole("button", { name: "Not now" }).click();

  await expect(page.getByText(/^Luddy is off\. It has read nothing/)).toBeVisible();
  await page.reload();
  await expect(h1(page)).toHaveText("Before you start");
  expect(provider.requests()).toEqual([]);
});

test("a wrong key shows E1 at the form, and sends one request", async ({ context, provider }) => {
  provider.use({ kind: "error", code: "E1" });
  const page = await installTab(context);
  await page.getByRole("button", { name: AGREE }).click();
  await page.getByRole("radio", { name: "Side panel only" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: "OpenAI", exact: true }).check();
  await keyField(page).fill(KEY);
  await page.getByRole("button", { name: "Test connection" }).click();

  await expect(page.getByRole("alert")).toContainText("OpenAI");
  await expect(page.getByRole("alert")).not.toContainText(KEY);
  expect(provider.requests()).toHaveLength(1);
});

test("the privacy link opens the draft policy", async ({ context }) => {
  const page = await installTab(context);
  const opened = context.waitForEvent("page");
  await page
    .getByRole("link", { name: /privacy/i })
    .first()
    .click();
  const policy = await opened;
  await policy.waitForLoadState();

  await expect(h1(policy)).toHaveCount(1);
  expect(await problemsOf(policy)).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(
    `the side panel fits and is accessible, ${colorScheme}`,
    { tag: "@a11y" },
    async ({ context, extensionId }) => {
      const page = await openPanelPage(context, extensionId);
      await page.emulateMedia({ colorScheme });
      await expect(page.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
      for (const width of PANEL_WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        expect(await overflowOf(page), String(width)).toBe(0);
      }
      expect(await problemsOf(page)).toEqual([]);
    },
  );
}

test("the side panel has the font and size of the design system", async ({
  context,
  extensionId,
}) => {
  const page = await openPanelPage(context, extensionId);
  const look = await page.evaluate(async () => {
    await document.fonts.ready;
    const { fontFamily, fontSize, margin } = getComputedStyle(document.body);
    return { font: fontFamily.split(",")[0], fontSize, margin };
  });

  expect(look).toMatchObject({ font: '"Inter Variable"', margin: "0px" });
  expect(look.fontSize).not.toBe("12px");
});
