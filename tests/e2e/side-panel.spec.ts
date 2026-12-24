/** J1 to J3 and J5 beside a LinkedIn page, and what goes wrong on the way, in side-panel-only mode. */
import type { Page } from "@playwright/test";
import { ANALYSIS, DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import type { Scenario } from "../mock-provider/server";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import { openPanelPage } from "./support/screens";
import { expect, test } from "./support/setup";
import { shortenTimeLimits } from "./support/time-limits";
import { stopWorker } from "./support/worker-code";

const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");
const ANSWER = {
  kind: "success",
  content: madeUpAnswer,
  sources: [{ url: "https://news.example/a", title: "A page" }],
} as const;
const OPENAI = { mode: "side-panel", provider: "openai", search: "native" } as const;
const OFFLINE = "This computer is offline. Your text is still here.";
const UNUSABLE = "The answer did not arrive in a usable form, so Luddy is not showing it.";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const insight = (page: Page) => page.getByRole("textbox", { name: "Draft: Add insight" });
const verdicts = (page: Page) => page.getByRole("heading", { level: 4 });
const draft = async (panel: Page) => {
  await panel.getByLabel("Post text").fill(POST);
  await button(panel, "Draft comments").click();
};

test.beforeEach(({ provider }) => {
  provider.use(ANSWER);
});

const JOURNEYS: Readonly<Record<string, (panel: Page) => Promise<void>>> = {
  "J1, a comment": async (panel) => {
    await draft(panel);
    await button(panel, "Copy").click();
    await expect(panel.getByText(/^Copied\./)).toBeVisible();
  },
  "J2, a reply": async (panel) => {
    await panel.getByRole("radio", { name: "Reply" }).check();
    await panel.getByLabel("Comment you are replying to").fill("How do you know?");
    await panel.getByLabel("Post text").fill(POST);
    await button(panel, "Draft replies").click();
    await button(panel, "Copy").click();
    await expect(panel.getByText(/^Copied\./)).toBeVisible();
  },
  "J3, research": async (panel) => {
    await panel.getByRole("tab", { name: "Research" }).click();
    await panel.getByLabel("Post text").fill(POST);
    await button(panel, "Research this text").click();
    await button(panel, "Search and check").click();
    await expect(verdicts(panel)).toHaveText(["Claim 1: Supported", "Claim 2: Supported"]);
  },
};
for (const [name, walk] of Object.entries(JOURNEYS)) {
  test(`${name}: the page stays as it is, and nothing offers to insert (AC-018b)`, async ({
    context,
    extensionId,
    readyExtension,
  }) => {
    await readyExtension(OPENAI);
    const feed = await context.newPage();
    await feed.goto(`${LINKEDIN_ORIGIN}/feed/`);
    const before = await feed.content();
    const panel = await openPanelPage(context, extensionId);
    await walk(panel);

    await expect(panel.getByRole("button", { name: /insert/i })).toHaveCount(0);
    expect(await feed.content()).toBe(before);
  });
}

test("J5, a voice: written once, and in the next drafts", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const settings = await context.newPage();
  await settings.goto(`chrome-extension://${extensionId}/app.html#/voice`);
  await settings.getByLabel("Tone").click();
  await settings.getByRole("option", { name: "Direct" }).click();
  await settings.getByLabel("Expertise").fill("Supply chain planning");
  await button(settings, "Add a sample").click();
  await settings.getByLabel("Sample 1").fill("Plans fail in the handover.");
  await button(settings, "Save voice").click();
  await expect(settings.getByText("Tone, expertise and 1 sample set")).toBeVisible();

  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await expect(insight(panel)).toHaveValue(DRAFTS.insight);
  expect(provider.requests().map(requestName)).toEqual(["drafts"]);
  const request = JSON.stringify(provider.requests());
  for (const words of ["direct", "Supply chain planning", "Plans fail in the handover."]) {
    expect(request).toContain(words);
  }
});

test("another provider while the panel is open: new line, new notice, new place", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ ...OPENAI, provider: "anthropic" });
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await JOURNEYS["J3, research"]?.(panel);
  provider.clear();
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/providers`);
  await app
    .getByRole("listitem", { name: "Anthropic", exact: true })
    .getByRole("button", { name: "Use this" })
    .click();

  // The panel belongs to the browser tab in front, and shows what was done there.
  await panel.bringToFront();
  await expect(panel.getByText(/^Sends to Anthropic, .*web search/)).toBeVisible();
  await button(panel, "Research again").click();
  await expect(panel.getByText("send them to Anthropic.")).toBeVisible();
  expect(provider.requests()).toEqual([]);
  await button(panel, "Search and check").click();
  await expect.poll(() => provider.requests().length).toBe(5);
  expect(new Set(provider.requests().map(({ format }) => format))).toEqual(new Set(["anthropic"]));
});

test("offline: E5, the text stays, and it works again afterwards", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await context.setOffline(true);
  await draft(panel);
  await expect(panel.getByRole("alert")).toContainText(OFFLINE);
  await expect(panel.getByLabel("Post text")).toHaveValue(POST);
  expect(provider.requests()).toEqual([]);

  await context.setOffline(false);
  await button(panel, "Try again").click();
  await expect(insight(panel)).toHaveValue(DRAFTS.insight);
});

test("the worker stops during research: E9, with the text and the drafts (AC-023d)", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await expect(insight(panel)).toHaveValue(DRAFTS.insight);
  provider.use({ kind: "never" });
  await panel.getByRole("tab", { name: "Research" }).click();
  await button(panel, "Research this text").click();
  await button(panel, "Search and check").click();
  await expect.poll(() => provider.requests().at(-1)?.end).toBe("open");
  await stopWorker(context, panel);

  await expect(panel.getByRole("alert")).toContainText(UNUSABLE);
  await expect(button(panel, "Try again")).toBeVisible();
  await expect(panel.getByLabel("Post text")).toHaveValue(POST);
  await panel.getByRole("tab", { name: "Draft" }).click();
  await expect(insight(panel)).toHaveValue(DRAFTS.insight);
});

test("the worker stops while drafts are written: E9, with the text (AC-023d)", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  provider.use({ kind: "never" });
  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await expect.poll(() => provider.requests().at(-1)?.end).toBe("open");
  await stopWorker(context, panel);

  await expect(panel.getByRole("alert")).toContainText(UNUSABLE);
  await expect(button(panel, "Try again")).toBeVisible();
  await expect(panel.getByLabel("Post text")).toHaveValue(POST);
});

type Failure = Readonly<{
  code: string;
  scenario: Scenario;
  message: string;
  action: string;
  provider?: "openai" | "anthropic";
}>;
/** E5 is above. The words are those of ux-spec §6.2. */
const FAILURES: readonly Failure[] = [
  {
    code: "E1",
    scenario: { kind: "error", code: "E1" },
    message: "OpenAI did not accept your key. It may be mistyped, expired or removed.",
    action: "Check key",
  },
  {
    code: "E2",
    scenario: { kind: "error", code: "E2" },
    message: "OpenAI does not offer the model “gpt-6.2-sol” to your account.",
    action: "Choose a model",
  },
  {
    code: "E3",
    scenario: { kind: "error", code: "E3" },
    message: "Your OpenAI account has reached its limit or has no credit left.",
    action: "Switch provider",
  },
  {
    code: "E4",
    scenario: { kind: "never" },
    message: "OpenAI took too long to answer. Nothing was changed. Trying again may cost money.",
    action: "Try again",
  },
  {
    code: "E6",
    scenario: { kind: "error", code: "E6" },
    message: "OpenAI is having problems. Try again later or switch provider.",
    action: "Switch provider",
  },
  {
    code: "E7",
    scenario: { kind: "error", code: "E7" },
    message: "OpenAI asks you to slow down. Wait a moment, then try again.",
    action: "Try again",
  },
  {
    code: "E8",
    scenario: { kind: "error", code: "E8" },
    message: "Your Anthropic organisation does not allow requests from a browser.",
    action: "Switch provider",
    provider: "anthropic",
  },
  { code: "E9", scenario: { kind: "bad-json" }, message: UNUSABLE, action: "Try again" },
  {
    code: "E10",
    scenario: { kind: "refusal" },
    message: "OpenAI declined to answer this request.",
    action: "Edit text",
  },
  {
    code: "E14",
    scenario: { kind: "error", code: "E14" },
    message: "This text is too long for gpt-6.2-sol. Make it shorter, then try again.",
    action: "Edit text",
  },
];
for (const { code, scenario, message, action, provider: name = "openai" } of FAILURES) {
  test(`${code}: its message, its way on, and one request (AC-023b)`, async ({
    context,
    extensionId,
    worker,
    provider,
    readyExtension,
  }) => {
    await readyExtension({ ...OPENAI, provider: name });
    if (code === "E4") await shortenTimeLimits(worker, { DRAFT_TIMEOUT_CLOUD_MS: 2_000 });
    provider.use(scenario);
    const panel = await openPanelPage(context, extensionId);
    await draft(panel);
    // The limit counts from the press. The request must have left before it ends.
    if (code === "E4") await expect.poll(() => provider.requests().at(-1)?.end).toBe("open");

    await expect(panel.getByRole("alert")).toContainText(message);
    await expect(button(panel, action)).toBeVisible();
    await expect(panel.getByLabel("Post text")).toHaveValue(POST);
    expect(provider.requests().map(requestName)).toEqual(["drafts"]);
  });
}
