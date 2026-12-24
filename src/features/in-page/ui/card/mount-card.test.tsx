import { act, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { answers, page, prepareCard, reads } from "../../../../../tests/setup/card";
import {
  answer,
  field,
  messages,
  prepareDraftTab,
  press,
  user,
} from "../../../../../tests/setup/draft-tab";
import type { CardUi } from "./card-page";
import { mountCard } from "./mount-card";

const change = (step: () => void) =>
  act(async () => {
    step();
    await Promise.resolve();
  });

beforeEach(() => {
  prepareDraftTab();
  prepareCard();
  document.body.replaceChildren(document.createElement("div"));
});

it("draws the card, reads again at the next opening, and stores edits before it goes", async () => {
  let ui = {} as CardUi;
  await change(() => (ui = mountCard(document.querySelector("div") as HTMLElement, page)));
  expect(screen.getByText("Small teams ship more often.")).toBeTruthy();

  reads({ text: "Another text." });
  await change(() => ui.flush());
  await change(() => ui.open());
  expect(screen.getByText("Another text.")).toBeTruthy();

  answers();
  await press("Draft comments");
  const drafts = [{ draftId: "one", angle: "insight", text: "A thought." }];
  await answer({ type: "result", result: { kind: "draft", setId: "set-9", drafts } });
  await user.type(field("Draft: Add insight"), "!");
  await change(() => {
    ui.flush();
    ui.unmount();
  });
  expect(messages("workspace.save-edit")).toEqual([
    expect.objectContaining({ text: "A thought.!" }),
  ]);
  expect(document.querySelector("div")?.childElementCount).toBe(0);
});

it("brings its styles into the shadow root, and keeps the ones that are there", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = host.attachShadow({ mode: "open" });
  root.adoptedStyleSheets = [new CSSStyleSheet()];
  const container = root.appendChild(document.createElement("div"));
  await change(() => mountCard(container, page));
  expect(root.adoptedStyleSheets).toHaveLength(2);
});
