/** T-084: the usage summary of ST5 as a real file: the same as the preview, and only counts. */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import type { MockRequest } from "../mock-provider/format";
import { settled } from "./support/axe";
import { pressOn } from "./support/keyboard";
import {
  expectFitAndAccessible,
  openPanelPage,
  overflowOf,
  PAGE_WIDTHS,
  THEMES,
} from "./support/screens";
import { expect, MADE_UP_KEY, test } from "./support/setup";

const OPENAI = { mode: "side-panel", provider: "openai" } as const;
const MARKERS = {
  post: "markerpostqzvw",
  name: "markernameqzvw",
  address: "https://markeraddressqzvw.example/a",
  comment: "markercommentqzvw",
  draft: "markerdraftqzvw",
};

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const section = (page: Page) => page.locator("[data-section=usage-summary]");
const preview = (page: Page) => section(page).locator("code");
const open = async (page: Page, extensionId: string) => {
  await page.goto(`chrome-extension://${extensionId}/app.html#/data`);
  await expect(section(page)).toBeVisible();
};
const markedAnswer = (request: MockRequest) =>
  requestName(request) === "drafts"
    ? { ...DRAFTS, insight: `${DRAFTS.insight} ${MARKERS.draft}` }
    : madeUpAnswer(request);

test("the file is the preview, and holds counts only (AC-026a, AC-026b)", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  provider.use({ kind: "success", content: markedAnswer });
  const panel = await openPanelPage(context, extensionId);
  await panel
    .getByLabel("Post text")
    .fill(`${MARKERS.post} by ${MARKERS.name}, see ${MARKERS.address}`);
  await panel.getByLabel("Other visible comments").fill(MARKERS.comment);
  await button(panel, "Draft comments").click();
  await expect(panel.getByRole("textbox", { name: "Add insight" })).toHaveValue(
    new RegExp(MARKERS.draft),
  );
  await button(panel, "Copy").click();
  await expect(panel.getByText(/^Copied\./)).toBeVisible();

  const page = await context.newPage();
  await open(page, extensionId);
  const before = provider.requests().length;
  await expect(button(page, "Save file")).toHaveCount(0);
  await button(page, "Preview summary").click();
  const shown = await preview(page).textContent();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Save file").click(),
  ]);

  expect(download.suggestedFilename()).toBe("luddy-usage-summary.json");
  const file = await readFile(await download.path(), "utf8");
  expect(file).toBe(shown);
  const { counts, ...others } = JSON.parse(file) as { counts: Record<string, unknown>[] };
  expect(others).toEqual({ activated_within_24h: "yes" });
  expect(counts.map(({ event }) => event).sort()).toEqual([
    ...["draft_copied", "provider_connected", "request_completed", "suggestions_shown"],
  ]);
  for (const one of counts) {
    expect(Object.keys(one)).toEqual(["date", "event", "provider", "outcome", "count"]);
  }
  const installedAt = await page.evaluate(async () => {
    const answer: { data: { installedAt: string } } = await chrome.runtime.sendMessage({
      ...{ v: 1, type: "data.list" },
    });
    return answer.data.installedAt;
  });
  for (const secret of [...Object.values(MARKERS), MADE_UP_KEY, installedAt, "installed", "http"]) {
    expect(file, secret).not.toContain(secret);
  }
  expect(provider.requests()).toHaveLength(before);
});

/** The counts say the day, so each picture would be another. Only the days are made up here. */
const sameDay = (page: Page) =>
  page.addInitScript(() => {
    type Answer = { data?: { usage?: { date: string }[] } };
    const runtime = chrome.runtime as unknown as { sendMessage: (one: object) => Promise<Answer> };
    const send = runtime.sendMessage.bind(chrome.runtime);
    runtime.sendMessage = async (one) => {
      const answer = await send(one);
      const usage = answer.data?.usage?.map((count) => ({ ...count, date: "2026-12-23" }));
      return usage ? { ...answer, data: { ...answer.data, usage } } : answer;
    };
  });

const STATES: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  preview: async (page) => {
    await button(page, "Preview summary").click();
    await expect(preview(page)).toContainText("provider_connected");
  },
  empty: async (page) => {
    await button(page, "Delete usage counts").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete usage counts" })
      .click();
    await expect(section(page).getByText("No usage yet.")).toBeVisible();
    await expect(section(page).getByRole("button")).toHaveCount(0);
  },
  error: async (page) => {
    await page.evaluate(() => {
      URL.createObjectURL = () => {
        throw new Error("no memory");
      };
    });
    await button(page, "Preview summary").click();
    await button(page, "Save file").click();
    await expect(section(page).getByRole("alert")).toHaveText("The file was not saved. Try again.");
  },
};
for (const [name, reach] of Object.entries(STATES)) {
  test(
    `the summary, ${name}, fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, readyExtension }) => {
      await readyExtension(OPENAI);
      const page = await context.newPage();
      await open(page, extensionId);
      await reach(page);
      await expectFitAndAccessible(page, PAGE_WIDTHS, `summary ${name}`);
    },
  );

  test(
    `the summary, ${name}, looks as before`,
    { tag: "@visual" },
    async ({ context, extensionId, readyExtension }) => {
      await readyExtension(OPENAI);
      const page = await context.newPage();
      await sameDay(page);
      await open(page, extensionId);
      await reach(page);
      await page.mouse.move(0, 0);
      for (const colorScheme of THEMES) {
        await page.emulateMedia({ colorScheme });
        for (const width of PAGE_WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          await settled(page);
          expect.soft(await overflowOf(page), `${name} at ${width}`).toBe(0);
          await expect
            .soft(section(page))
            .toHaveScreenshot(`summary-${name}-${width}-${colorScheme}.png`, {
              maxDiffPixelRatio: 0.01,
            });
        }
      }
    },
  );
}

test(
  "without a mouse: preview, then save",
  { tag: "@a11y" },
  async ({ context, extensionId, readyExtension }) => {
    await readyExtension(OPENAI);
    const page = await context.newPage();
    await open(page, extensionId);
    await pressOn(page, "Preview summary");
    await expect(page.getByRole("heading", { name: "What the file will hold" })).toBeFocused();
    const saved = page.waitForEvent("download");
    await pressOn(page, "Save file");
    expect(await readFile(await (await saved).path(), "utf8")).toBe(
      await preview(page).textContent(),
    );
    await expect(section(page).getByText("Chrome is saving the file.")).toBeVisible();
  },
);
