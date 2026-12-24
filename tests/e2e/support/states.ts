/** Every screen in a state that shows most of it. The accessibility and the visual sweep use them. */
import type { Page } from "@playwright/test";
import { ANALYSIS, madeUpAnswer } from "../../mock-provider/answers";
import type { MockProvider } from "../../mock-provider/server";
import { expect, type Setup } from "./setup";

export const ANSWER = {
  kind: "success",
  content: madeUpAnswer,
  sources: [{ url: "https://news.example/a", title: "A page", date: "2025-04-30" }],
} as const;
export const READY = { mode: "side-panel", provider: "openai", search: "native" } as const;
const NO_AI = { mode: "side-panel", provider: null } as const;
const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

type State = Readonly<{ page: Page; provider: MockProvider }>;
type Screen = Readonly<{
  path: string;
  /** Null: just installed. */
  setup?: Setup | null;
  reach?: (state: State) => Promise<void>;
}>;

export const draft = async ({ page }: State) => {
  await page.getByLabel("Post text").fill(POST);
  await button(page, "Draft comments").click();
};
const research = async ({ page }: State) => {
  await page.getByRole("tab", { name: "Research" }).click();
  await page.getByLabel("Post text").fill(POST);
  await button(page, "Research this text").click();
  await button(page, "Search and check").click();
};
const waiting = async (state: State) => {
  state.provider.use({ kind: "never" });
  await draft(state);
  await expect(button(state.page, "Cancel")).toBeFocused();
};

export const SCREENS: Readonly<Record<string, Screen>> = {
  "OB1 disclosure": { path: "app.html#/consent", setup: null },
  "OB2 mode": { path: "app.html#/mode", setup: NO_AI },
  "OB3 connect": { path: "app.html#/connect", setup: NO_AI },
  "OB4 finish": { path: "app.html#/finish" },
  "ST1 providers": { path: "app.html#/providers/openai" },
  "ST2 search": { path: "app.html#/search" },
  "ST3 voice": {
    path: "app.html#/voice",
    reach: ({ page }) => button(page, "Add a sample").click(),
  },
  "ST4 appearance": { path: "app.html#/appearance" },
  "ST5 data": { path: "app.html#/data" },
  "ST5 question": {
    path: "app.html#/data",
    reach: async ({ page }) => {
      await button(page, "Delete OpenAI key").click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
    },
  },
  "SP1 empty": { path: "sidepanel.html" },
  "SP1 loading": { path: "sidepanel.html", reach: waiting },
  "SP1 drafts": {
    path: "sidepanel.html",
    reach: async (state) => {
      await draft(state);
      await expect(state.page.getByRole("heading", { level: 3 })).toHaveCount(3);
    },
  },
  "SP1 error": {
    path: "sidepanel.html",
    reach: async (state) => {
      state.provider.use({ kind: "error", code: "E7" });
      await draft(state);
      await expect(state.page.getByRole("alert")).toBeVisible();
    },
  },
  "SP2 results": {
    path: "sidepanel.html",
    reach: async (state) => {
      await research(state);
      await expect(state.page.getByRole("heading", { level: 4 })).toHaveCount(2);
    },
  },
  "SP3 setup needed": {
    path: "sidepanel.html",
    setup: null,
    reach: ({ page }) => expect(page.getByRole("heading", { name: "Luddy is off." })).toBeVisible(),
  },
  "privacy draft": { path: "privacy-draft.html" },
};
