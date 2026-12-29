/** ST5 in the real extension: what is stored, deleting it one by one, and all at once. */
import type { Page, Worker } from "@playwright/test";
import { madeUpAnswer } from "../mock-provider/answers";
import { expectFitAndAccessible, openPanelPage, PAGE_WIDTHS } from "./support/screens";
import { expect, MADE_UP_KEY, test } from "./support/setup";

const POST = "Small teams ship more often.";
const OPENAI = { mode: "side-panel", provider: "openai" } as const;
const AGREE = "I am 18 or older and I agree";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const row = (page: Page, name: string) => page.getByRole("listitem", { name, exact: true });
const open = async (page: Page, extensionId: string) => {
  await page.goto(`chrome-extension://${extensionId}/app.html#/data`);
  await expect(row(page, "OpenAI key")).toBeVisible();
};
const saveVoice = async (page: Page) => {
  const answer = await page.evaluate(() => {
    const voice = { tone: "warm", expertise: "", language: null, avoidPhrases: [], samples: [] };
    return chrome.runtime.sendMessage<object, unknown>({ v: 1, type: "voice.save", voice });
  });
  expect(answer).toMatchObject({ ok: true });
};
const remove = async (page: Page, item: string) => {
  await button(page, `Delete ${item}`).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: `Delete ${item}` })
    .click();
  await expect(page.getByText(`Deleted: ${item}.`)).toBeVisible();
};
const draftAndCopy = async (panel: Page) => {
  await panel.getByLabel("Post text").fill(POST);
  await button(panel, "Draft comments").click();
  await button(panel, "Copy").click();
  await expect(panel.getByText(/^Copied\./)).toBeVisible();
};

/** Everything that is left in the browser's own stores, and the site access. */
const leftIn = (worker: Worker) =>
  worker.evaluate(async () => {
    const databases = await indexedDB.databases();
    const { origins = [] } = await chrome.permissions.getAll();
    const manifest = chrome.runtime.getManifest() as { host_permissions?: string[] };
    const required = manifest.host_permissions ?? [];
    return {
      session: await chrome.storage.session.get(null),
      local: await chrome.storage.local.get(null),
      databases: databases.map(({ name }) => name),
      access: origins.filter((origin) => !required.includes(origin)),
    };
  });

test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer });
});

test("the counts after a draft and a copy, and the install time (AC-025e)", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await draftAndCopy(panel);
  const page = await context.newPage();
  await open(page, extensionId);

  const counts = row(page, "Usage counts");
  await expect(counts).toContainText(/Sets of drafts shown\s*1/);
  await expect(counts).toContainText(/Sets used by copying\s*1/);
  await expect(row(page, "First drafts")).toContainText("First drafts within 24 hours: yes");
  await expect(row(page, "Install time")).toContainText(String(new Date().getFullYear()));
  await expect(page.locator("body")).not.toContainText(POST);
  await expect(page.locator("body")).not.toContainText(MADE_UP_KEY);
});

test("each item can be deleted on its own (AC-025a)", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const page = await context.newPage();
  await open(page, extensionId);
  await saveVoice(page);
  await remove(page, "voice profile");
  await remove(page, "usage counts");
  await remove(page, "install time");
  await remove(page, "OpenAI key");
  await expect(row(page, "AI keys")).toContainText("Nothing stored");
  await remove(page, "provider and app settings");
  await remove(page, "consent");
  await expect(page.getByRole("link", { name: "Review and decide" })).toBeVisible();
  await expect(row(page, "Consent")).toContainText("Nothing stored");
});

test("withdrawing turns the open panel off, and the settings stay (AC-016d)", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await expect(panel.getByLabel("Post text")).toBeVisible();
  const page = await context.newPage();
  await open(page, extensionId);
  await button(page, "Withdraw consent").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Withdraw consent" }).click();

  await expect(page.getByText("Consent withdrawn. Luddy is off.")).toBeVisible();
  await expect(row(page, "Provider and app settings")).toContainText("OpenAI");
  await expect(panel.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
});

test("Delete everything during a request: nothing is left, and setup starts again (AC-025b)", async ({
  context,
  extensionId,
  worker,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await draftAndCopy(panel);
  provider.use({ kind: "never" });
  await button(panel, "New drafts").click();
  await expect.poll(() => provider.requests().at(-1)?.end).toBe("open");
  const page = await context.newPage();
  await open(page, extensionId);
  await button(page, "Delete everything").click();
  await expect(button(page, "Cancel")).toBeFocused();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete everything" }).click();

  await expect(page.getByText(/^Everything was deleted\./)).toBeVisible();
  await expect(button(page, AGREE)).toBeVisible();
  await expect.poll(() => provider.requests().at(-1)?.end).toBe("closed-by-client");
  await expect(panel.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
  // The open pages ask for the state, and a read makes an empty database again.
  const { databases, ...left } = await leftIn(worker);
  expect(left).toEqual({ session: {}, local: {}, access: [] });
  expect(databases.every((name) => name === "luddy")).toBe(true);
  expect(
    await page.evaluate(() =>
      chrome.runtime.sendMessage<object, unknown>({ v: 1, type: "data.list" }),
    ),
  ).toMatchObject({
    data: {
      secrets: [],
      settings: null,
      voice: "none",
      consent: null,
      usage: [],
      installedAt: null,
    },
  });
});

const STATES: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  "with all rows": (page) => expect(row(page, "Usage counts")).toBeVisible(),
  "with the question about a key": async (page) => {
    await button(page, "Delete OpenAI key").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
  },
  "with the question about consent": async (page) => {
    await button(page, "Withdraw consent").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
  },
  "with the question about everything": async (page) => {
    await button(page, "Delete everything").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
  },
};
for (const [name, reach] of Object.entries(STATES)) {
  test(
    `ST5 ${name} fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, readyExtension }) => {
      await readyExtension(OPENAI);
      const page = await context.newPage();
      await open(page, extensionId);
      await reach(page);
      await expectFitAndAccessible(page, PAGE_WIDTHS, `ST5 ${name}`);
    },
  );
}
