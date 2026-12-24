/**
 * T-078: one long session with a marker in everything that is private. Each marker is one word, so a
 * search finds it also in a file that Chrome has compressed.
 */
import type { Page } from "@playwright/test";
import { MARKER_NAMES, PEOPLE } from "../fixtures/linkedin/v1/markup";
import { ANALYSIS, DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import type { MockRequest } from "../mock-provider/format";
import type { MockProvider } from "../mock-provider/server";
import { HAS_IN_PAGE } from "./support/build";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { filesWith, listen, storesOf } from "./support/leaks";
import { openPanelBeside, openPanelPage } from "./support/screens";
import { useSelection } from "./support/selection";
import { expect, test } from "./support/setup";

const KEY = "made-up-marker-wxyz";
const VOICE = {
  expertise: "markerexpertiseqzvw",
  sample: "markersampleqzvw",
  phrase: "markerphraseqzvw",
};
const CONTENT = {
  post: "markerpostqzvw",
  other: "markercommentqzvw",
  draft: "markerdraftqzvw",
  edit: "markereditqzvw",
  cardEdit: "markercardeditqzvw",
  claim: "markerclaimqzvw",
  /** A person's name inside a text that the user pastes or selects. It is sent as it is. */
  pastedName: "markerpastednameqzvw",
  selected: "markerselectedqzvw",
  selectedName: "markerselectednameqzvw",
};
/** Typed and never saved, so not even the settings may hold them. */
const UNSAVED = {
  shownKey: "markershownkeyqzvw",
  model: "markermodelqzvw",
  address: "markeraddressqzvw",
};
/** Written on purpose, in the same store: the search of the files has to find this one. */
const CONTROL = "markercontrolqzvw";

type Beside = Parameters<typeof openPanelBeside>[0] & Readonly<{ provider: MockProvider }>;

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const PAGE = { url: "https://news.example/a", title: "A page", date: "2025-04-30" };

function markedAnswer(request: MockRequest): unknown {
  const [first, ...others] = ANALYSIS.claims;
  const name = requestName(request);
  if (name === "drafts") return { ...DRAFTS, insight: `${DRAFTS.insight} ${CONTENT.draft}` };
  if (name === "analysis") {
    return {
      ...ANALYSIS,
      summary: `${ANALYSIS.summary} ${CONTENT.claim}`,
      claims: [first, ...others],
    };
  }
  return madeUpAnswer(request);
}

/** The key and the voice are typed as a user types them, so that Chrome may offer to keep them. */
async function typeSecrets(page: Page, app: string): Promise<void> {
  await page.goto(`${app}#/providers`);
  await button(page, "Edit").or(button(page, "Close")).first().waitFor();
  if (await button(page, "Edit").count()) await button(page, "Edit").first().click();
  await page.locator("input[type=password]").fill(KEY);
  await button(page, "Test connection").click();
  await expect(page.getByText("ends in wxyz").first()).toBeVisible();

  await page.goto(`${app}#/voice`);
  await page.getByLabel("Expertise").fill(VOICE.expertise);
  await page.getByLabel("Phrases to avoid").fill(VOICE.phrase);
  await button(page, "Add a sample").click();
  await page.getByLabel("Sample 1").fill(VOICE.sample);
  await button(page, "Save voice").click();
  await expect(page.getByText(/1 sample/)).toBeVisible();
}

/** Chrome keeps what stands in the fields of a tab, so this tab is loaded again and stays open. */
async function typeWithoutSaving(page: Page, app: string): Promise<void> {
  const fill = async () => {
    await page.getByRole("radio", { name: "OpenAI-compatible", exact: true }).check();
    await page.getByRole("button", { name: /^Show API key/ }).click();
    await page.getByLabel("API key").and(page.locator("input")).fill(UNSAVED.shownKey);
    await page.getByLabel("Model", { exact: true }).fill(UNSAVED.model);
    await page.getByLabel("Base URL").fill(`https://${UNSAVED.address}.invalid/v1`);
  };
  await page.goto(`${app}#/connect`);
  await fill();
  await page.reload();
  await fill();
}

/** Without a part in the page, the way from LinkedIn is the right-click menu. */
async function useSelectionBesidePanel(luddy: Beside): Promise<void> {
  const { context, worker, provider } = luddy;
  const feed = await openLinkedIn({ context }, "open-boxes");
  const shown = await feed.locator("body").innerText();
  for (const name of [PEOPLE.author.name, PEOPLE.second.name]) expect(shown).toContain(name);
  const words = `${CONTENT.selected} by ${CONTENT.selectedName}`;
  await useSelection(worker, feed.url(), words);
  const panel = await openPanelBeside(luddy, feed);
  await expect(panel.getByLabel("Post text")).toHaveValue(words);
  const before = provider.requests().length;
  await button(panel, "Draft comments").click();
  await expect(panel.getByRole("heading", { level: 3 })).toHaveCount(3);
  // What is promised: the selected text goes as it is, with the name in it, and nothing else does.
  const sent = JSON.stringify(provider.requests().slice(before));
  for (const marker of [CONTENT.selected, CONTENT.selectedName]) expect(sent).toContain(marker);
}

async function draftAndResearch(panel: Page): Promise<void> {
  await panel
    .getByLabel("Post text")
    .fill(`Small teams ship more. ${CONTENT.post} ${CONTENT.pastedName}`);
  await panel.getByLabel("Other visible comments").fill(CONTENT.other);
  await button(panel, "Draft comments").click();
  await expect(panel.getByRole("heading", { level: 3 })).toHaveCount(3);
  const text = panel.getByRole("textbox", { name: "Add insight" });
  await expect(text).toHaveValue(new RegExp(CONTENT.draft));
  await button(panel, "Shorter").click();
  await expect(button(panel, "Undo")).toBeVisible();
  await text.fill(`${DRAFTS.insight} ${CONTENT.edit}`);
  // The edit is stored a moment after the last key.
  await expect
    .poll(
      () => panel.evaluate(async () => JSON.stringify(await chrome.storage.session.get(null))),
      { message: "the edit is stored" },
    )
    .toContain(CONTENT.edit);

  await panel.getByRole("tab", { name: "Research" }).click();
  await button(panel, "Research this text").click();
  await button(panel, "Search and check").click();
  await expect(panel.getByRole("heading", { level: 4 })).toHaveCount(2);
}

test("a long session leaves no key, voice, post, name or draft where it must not be", async ({
  context,
  extensionId,
  profile,
  provider,
  readyExtension,
  worker,
}) => {
  // Three requests in each of three places, every page, and the end of the browser.
  test.setTimeout(120_000);
  const app = `chrome-extension://${extensionId}/app.html`;
  await readyExtension({
    mode: HAS_IN_PAGE ? "in-page" : "side-panel",
    provider: "openai",
    search: "native",
  });
  const heard = await listen(context, worker);
  provider.use({ kind: "success", content: markedAnswer, sources: [PAGE] });
  const page = await context.newPage();
  await typeSecrets(page, app);
  const panel = await openPanelPage(context, extensionId);
  await draftAndResearch(panel);

  await typeWithoutSaving(await context.newPage(), app);

  await test.step("LinkedIn's page and the requests from it", async () => {
    if (!HAS_IN_PAGE) {
      await useSelectionBesidePanel({ context, worker, extensionId, provider });
      return;
    }
    const before = provider.requests().length;
    const feed = await openLinkedIn({ context }, "open-boxes");
    await triggersIn(feed).last().click();
    await cardIn(feed).getByRole("button", { name: "Draft comments", exact: true }).click();
    await expect(cardIn(feed).getByRole("heading", { level: 3 })).toHaveCount(3);
    expect(provider.requests().length).toBeGreaterThan(before);
    const text = cardIn(feed).getByRole("textbox", { name: "Add insight" });
    await text.fill(`${DRAFTS.insight} ${CONTENT.cardEdit}`);
    const open = await feed.evaluate(() => document.documentElement.outerHTML);
    for (const marker of [KEY, ...Object.values(VOICE), CONTENT.draft]) {
      expect(open, marker).not.toContain(marker);
    }
    const shown = await cardIn(feed).innerText();
    for (const marker of [KEY, ...Object.values(VOICE)])
      expect(shown, marker).not.toContain(marker);
  });

  const requests = provider.requests().filter((one) => requestName(one) !== "connection_test");
  const sent = requests.map(({ path, body }) => `${path} ${JSON.stringify(body)}`).join("\n");
  for (const marker of [VOICE.sample, CONTENT.post, CONTENT.pastedName])
    expect(sent, "is sent").toContain(marker);
  // Names in the details of LinkedIn's page. In every build such a page was open by now.
  const details = Object.values(PEOPLE).map((one) => one.path);
  for (const marker of [KEY, ...MARKER_NAMES, ...details])
    expect(sent, marker).not.toContain(marker);

  for (const path of ["#/providers", "#/search", "#/appearance", "#/data"]) {
    await heard.keepMessages(page);
    await page.goto(`${app}${path}`);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const html = await page.content();
    for (const marker of [KEY, ...Object.values(VOICE)]) expect(html, path).not.toContain(marker);
  }
  await heard.keepMessages(page);
  await heard.keepMessages(panel);
  expect(heard.messages(), "the messages are noted").toContain(CONTENT.draft);
  for (const marker of [KEY, ...Object.values(VOICE)]) {
    expect(heard.messages(), marker).not.toContain(marker);
  }

  const { session = "", ...kept } = await storesOf(page);
  expect(session, "the drafts of the session").toContain(CONTENT.edit);
  for (const marker of [KEY, ...Object.values(VOICE)]) expect(session).not.toContain(marker);
  expect(kept["diagnostics"], "something was logged").not.toBe("null");
  const typed = [...Object.values(VOICE), ...Object.values(CONTENT), ...Object.values(UNSAVED)];
  for (const marker of [KEY, ...typed, ...MARKER_NAMES]) {
    for (const [store, text] of Object.entries(kept)) expect(text, store).not.toContain(marker);
    expect(heard.console(), "console").not.toContain(marker);
  }

  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("control", 1);
        request.onupgradeneeded = () =>
          void request.result.createObjectStore("one").put({ value }, 1);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(new Error("cannot write"));
      }),
    CONTROL,
  );
  await context.close();

  expect(filesWith(profile, CONTROL), "the search works").not.toEqual([]);
  const found = [KEY, ...typed].flatMap((marker) =>
    filesWith(profile, marker).map((path) => `${marker} in ${path.slice(profile.length)}`),
  );
  expect(found).toEqual([]);
});

test("a key record that was changed is refused, and nothing is sent", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  provider.use({ kind: "success", content: madeUpAnswer });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const changed = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("luddy");
        open.onerror = () => reject(new Error("cannot open"));
        open.onsuccess = () => {
          let count = 0;
          const transaction = open.result.transaction("vault", "readwrite");
          transaction.oncomplete = () => {
            open.result.close();
            resolve(count);
          };
          transaction.objectStore("vault").openCursor().onsuccess = ({ target }) => {
            const cursor = (target as IDBRequest<IDBCursorWithValue | null>).result;
            if (!cursor) return;
            const record = cursor.value as { origin?: string };
            if (record.origin) {
              count += 1;
              cursor.update({ ...record, origin: "https://models.example.invalid" });
            }
            cursor.continue();
          };
        };
      }),
  );
  expect(changed).toBe(1);
  provider.clear();

  const panel = await openPanelPage(context, extensionId);
  await panel.getByLabel("Post text").fill("Small teams ship more often.");
  await button(panel, "Draft comments").click();

  await expect(panel.getByRole("alert")).toBeVisible();
  expect(provider.requests()).toEqual([]);
});
