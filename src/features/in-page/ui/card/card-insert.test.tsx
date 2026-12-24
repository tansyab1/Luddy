/** T-063: a draft goes into the comment box, and never over the user's words. */
import { PASTED_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { page, prepareCard, reads, says, showCard } from "../../../../../tests/setup/card";
import {
  answer,
  button,
  field,
  messages,
  prepareDraftTab,
  press,
  requests,
  user,
  writeText,
} from "../../../../../tests/setup/draft-tab";

const FAILED =
  "Luddy could not reach the comment box. Your draft is safe. Copy it and paste it yourself.";
const INSERTED = "Inserted. Check it, then post it with LinkedIn's button.";

const draftsWith = (text: string) => [
  { draftId: "one", angle: "insight" as const, text },
  { draftId: "two", angle: "question" as const, text: "A question?" },
  { draftId: "three", angle: "counterpoint" as const, text: "Another view." },
];
const DRAFTS = draftsWith("A thought.");

async function showDrafts(text = "A thought.") {
  const card = await showCard();
  await press("Draft comments");
  const drafts = draftsWith(text);
  await answer({ type: "result", result: { kind: "draft", setId: "set-1", drafts } });
  return card;
}
const names = (element: HTMLElement) =>
  within(element)
    .getAllByRole("button")
    .map((one) => one.textContent);
const hasFocus = (name: string) => document.activeElement === button(name);
const isPrimary = (name: string) => button(name).className.includes("bg-primary");

beforeEach(() => {
  prepareDraftTab();
  prepareCard();
});

describe("Insert", () => {
  it("is the main action, beside Copy", async () => {
    await showDrafts();
    expect([isPrimary("Insert"), isPrimary("Copy")]).toEqual([true, false]);
  });

  it("fills an empty box, folds to one line, and counts (AC-007a)", async () => {
    await showDrafts();
    await user.type(field("Draft: Add insight"), "!");
    await press("Insert");
    expect(page.insert.mock.calls).toEqual([["A thought.!", "fill"]]);
    expect(says(INSERTED)).toBe(true);
    expect(screen.queryByLabelText("Draft: Add insight")).toBeNull();
    expect(messages("draft.used")).toEqual([
      { v: 1, type: "draft.used", setId: "set-1", how: "insert" },
    ]);
    await press("Show drafts");
    expect(field("Draft: Add insight").value).toBe("A thought.!");
    expect(page.focusTitle).toHaveBeenCalled();
  });

  it("the drafts are there again when the card is opened after that", async () => {
    const card = await showDrafts();
    await press("Insert");
    await card.fold();
    await card.openAgain();
    expect(field("Draft: Add insight").value).toBe("A thought.");
  });

  it("asks when the box has text, and touches nothing before the answer (AC-007b)", async () => {
    page.composerState.mockReturnValue("has-text");
    await showDrafts();
    await press("Insert");
    const question = screen.getByRole("group", { name: "The comment box already has text." });
    expect(names(question)).toEqual(["Add after it", "Replace it", "Cancel"]);
    expect(page.insert).not.toHaveBeenCalled();
    await press("Add after it");
    expect(page.insert.mock.calls).toEqual([["A thought.", "append"]]);
    expect(says(INSERTED)).toBe(true);
  });

  it("replaces only if the user says so", async () => {
    page.composerState.mockReturnValue("has-text");
    await showDrafts();
    await press("Insert");
    await press("Replace it");
    expect(page.insert.mock.calls).toEqual([["A thought.", "replace"]]);
  });

  it.each(["Cancel", "Esc"])(
    "%s leaves everything, and Insert has the focus (AC-007c)",
    async (way) => {
      page.composerState.mockReturnValue("has-text");
      await showDrafts();
      await press("Insert");
      await (way === "Esc" ? user.keyboard("{Escape}") : press("Cancel"));
      expect(screen.queryByRole("group", { name: /already has text/ })).toBeNull();
      expect(page.insert).not.toHaveBeenCalled();
      expect(hasFocus("Insert")).toBe(true);
      expect(page.close).not.toHaveBeenCalled();
    },
  );

  it("asks too if the box got its text in the last moment", async () => {
    page.insert.mockResolvedValueOnce({ ok: false, reason: "has-text" });
    await showDrafts();
    await press("Insert");
    expect(says("The comment box already has text.")).toBe(true);
  });

  it("does not open a closed box, and says how to go on", async () => {
    page.composerState.mockReturnValue("closed");
    await showDrafts();
    await press("Insert");
    expect(
      says(
        "Open the comment box on this post first, then choose Insert. Luddy does not open it for you.",
      ),
    ).toBe(true);
    expect(page.insert).not.toHaveBeenCalled();
    page.composerState.mockReturnValue("empty");
    await press("Insert");
    expect(says(INSERTED)).toBe(true);
  });

  it("does not guess between boxes: Copy is the way on", async () => {
    page.composerState.mockReturnValue("unclear");
    await showDrafts();
    await press("Insert");
    expect(says(FAILED)).toBe(true);
    expect(page.insert).not.toHaveBeenCalled();
    expect([isPrimary("Insert"), isPrimary("Copy")]).toEqual([false, true]);
  });

  it.each(["changed", "refused"] as const)(
    "a box that has %s the text: the draft is safe, and nothing counts (AC-009b)",
    async (reason) => {
      page.insert.mockResolvedValue({ ok: false, reason });
      await showDrafts();
      await press("Insert");
      expect(says(FAILED)).toBe(true);
      expect(isPrimary("Copy")).toBe(true);
      expect(field("Draft: Add insight").value).toBe("A thought.");
      expect(messages("draft.used")).toEqual([]);
    },
  );

  it("asks about a gap first (R-006)", async () => {
    await showDrafts("A thought with [your own example].");
    await press("Insert");
    const question = screen.getByRole("group", { name: "This draft still has a gap." });
    expect(names(question)).toEqual(["Fill it in", "Insert anyway"]);
    expect(page.insert).not.toHaveBeenCalled();
    await press("Fill it in");
    const text = field("Draft: Add insight");
    expect(text.value.slice(text.selectionStart, text.selectionEnd)).toBe("[your own example]");
    await press("Insert");
    await press("Insert anyway");
    expect(page.insert).toHaveBeenCalledTimes(1);
  });

  it("an empty draft cannot be inserted", async () => {
    await showDrafts();
    await user.clear(field("Draft: Add insight"));
    await press("Insert");
    expect(page.insert).not.toHaveBeenCalled();
  });
});

describe("Copy in the page", () => {
  it("copies the draft and says so (AC-009a)", async () => {
    await showDrafts();
    await press("Copy");
    expect(writeText).toHaveBeenCalledWith("A thought.");
    expect(says("Copied")).toBe(true);
    expect(messages("draft.used")).toEqual([expect.objectContaining({ how: "copy" })]);
  });
});

describe("which comment is answered (T-064)", () => {
  const NEEDED =
    "Which comment are you answering? Select its text on the page, then choose Use selection.";
  const NOTE = "Selected text is sent as it is, including any names.";
  beforeEach(() => {
    page.kind = "reply";
  });

  it("uncertain: asks, and drafts nothing until it is known (AC-010b)", async () => {
    reads({}, "uncertain");
    await showCard();
    expect(says(NEEDED)).toBe(true);
    expect(says(NOTE)).toBe(true);
    expect(screen.queryByRole("button", { name: "Draft replies" })).toBeNull();
    expect(page.readSelection).not.toHaveBeenCalled();

    page.readSelection.mockReturnValue("Is it so?");
    await press("Use selection");
    expect(says(NEEDED)).toBe(false);
    expect(says("Replying to: “Is it so?”")).toBe(true);
    expect(says(NOTE)).toBe(true);
    await press("Draft replies");
    expect(requests.at(-1)).toMatchObject({
      ...{ kind: "draft", task: "reply" },
      source: { origin: "selection", target: { role: null, text: "Is it so?" } },
    });
  });

  it("then offers Copy only, and says why: Luddy cannot tell whose reply box is open (H2)", async () => {
    const COPY_ONLY =
      "Luddy cannot tell which reply box belongs to the comment you selected. Copy the draft and paste it yourself.";
    reads({}, "uncertain");
    page.readSelection.mockReturnValue("Is it so?");
    await showCard();
    await press("Use selection");
    expect(says(COPY_ONLY)).toBe(false);
    await press("Draft replies");
    await answer({ type: "result", result: { kind: "draft", setId: "set-1", drafts: DRAFTS } });
    expect(screen.queryByRole("button", { name: "Insert" })).toBeNull();
    expect(says(COPY_ONLY)).toBe(true);
    expect(isPrimary("Copy")).toBe(true);
    await press("Copy");
    expect(writeText).toHaveBeenCalledWith("A thought.");
  });

  it("a reply box that Luddy knows keeps Insert", async () => {
    reads({ target: { role: "Commenter 1", text: "The first one." } }, "known");
    await showCard();
    await press("Draft replies");
    await answer({ type: "result", result: { kind: "draft", setId: "set-1", drafts: DRAFTS } });
    expect(isPrimary("Insert")).toBe(true);
  });

  it("one endless sign is no text: it would be cut to nothing", async () => {
    reads({}, "uncertain");
    page.readSelection.mockReturnValue(`A${"\u0301".repeat(PASTED_TEXT_MAX_CHARS)}`);
    await showCard();
    await press("Use selection");
    expect(says("No text is selected. Select the comment first.")).toBe(true);
    expect(says(NEEDED)).toBe(true);
  });

  it("nothing selected: says so, and stays", async () => {
    reads({}, "uncertain");
    await showCard();
    await press("Use selection");
    expect(says("No text is selected. Select the comment first.")).toBe(true);
    expect(says(NEEDED)).toBe(true);
  });

  it("a known one can be changed (AC-010c)", async () => {
    reads({ target: { role: "Commenter 1", text: "The first one." } }, "known");
    await showCard();
    expect(says("Replying to: “The first one.”")).toBe(true);
    expect(says(NOTE)).toBe(false);
    await press("Change comment");
    expect(says(NEEDED)).toBe(true);
    page.readSelection.mockReturnValue("The second one.");
    await press("Use selection");
    expect(says("Replying to: “The second one.”")).toBe(true);
  });

  it("changing one's mind keeps the comment that was known", async () => {
    reads({ target: { role: "Commenter 1", text: "The first one." } }, "known");
    await showCard();
    await press("Change comment");
    await press("Cancel");
    expect(says("Replying to: “The first one.”")).toBe(true);
    expect(button("Draft replies")).toBeTruthy();
  });

  it("a comment on a post has nothing to choose", async () => {
    page.kind = "post";
    await showCard();
    expect(screen.queryByRole("button", { name: "Change comment" })).toBeNull();
  });
});
