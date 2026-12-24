/** T-062: what IP2 shows, in which order, and what it sends. */
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  answers,
  page,
  pageSource,
  prepareCard,
  reads,
  refuses,
  says,
  showCard,
  signal,
  waits,
} from "../../../../../tests/setup/card";
import {
  answer,
  button,
  destination,
  fail,
  field,
  messages,
  prepareDraftTab,
  press,
  requests,
  sendMessage,
  TEXTS,
  user,
} from "../../../../../tests/setup/draft-tab";

const LINE = "Sends to OpenAI, model-a.";
const DRAFTS = [
  { draftId: "one", angle: "insight", text: TEXTS.insight },
  { draftId: "two", angle: "question", text: TEXTS.question },
  { draftId: "three", angle: "counterpoint", text: TEXTS.counterpoint },
];
let sets = 0;
const drafted = () => {
  sets += 1;
  return answer({
    type: "result",
    result: { kind: "draft", setId: `set-${sets}`, drafts: DRAFTS },
  });
};
const showDrafts = async () => {
  const card = await showCard();
  await press("Draft comments");
  await drafted();
  return card;
};
const isBefore = (one: Element, other: Element) =>
  (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const describedBy = (element: Element) =>
  document.getElementById(element.getAttribute("aria-describedby") ?? "")?.textContent;

beforeEach(() => {
  prepareDraftTab();
  prepareCard();
});

describe("before anything is sent", () => {
  it("opening asks the worker for the view, and starts no job (AC-003a)", async () => {
    await showCard();
    expect(requests).toEqual([]);
    expect(messages("page.view-state")).toHaveLength(1);
  });

  it("notices, excerpt, line, action, in this order (RS-07)", async () => {
    reads({ isShortened: true, hasMedia: true });
    await showCard();
    const parts = [
      screen.getByText(/This post is shortened on the page/),
      screen.getByText(/has not seen the image/),
      screen.getByText("Small teams ship more often."),
      screen.getByText(LINE),
      button("Draft comments"),
    ];
    for (const [index, part] of parts.slice(1).entries()) {
      expect(isBefore(parts[index] as Element, part), String(index)).toBe(true);
    }
    expect(describedBy(button("Draft comments"))).toBe(LINE);
    expect(isBefore(button("Draft comments"), button("Research this post"))).toBe(true);
  });

  it("Read again takes what is visible now (AC-004a)", async () => {
    reads({ isShortened: true });
    await showCard();
    reads({ text: "Small teams ship more often. Here is why." });
    await press("Read again");
    expect(says(/shortened on the page/)).toBe(false);
    await press("Draft comments");
    expect(requests.at(-1)).toMatchObject({
      source: { text: "Small teams ship more often. Here is why.", isShortened: false },
    });
  });

  it("shows exactly the text that will be sent, with the comments", async () => {
    reads({ comments: [{ role: "Commenter 1", text: "I agree with this." }] });
    await showCard();
    expect(says("I agree with this.")).toBe(false);
    await press("Show text to send");
    expect(says("Commenter 1")).toBe(true);
    expect(says("I agree with this.")).toBe(true);
    await press("Hide text to send");
    expect(says("I agree with this.")).toBe(false);
  });

  it("says before sending that only a part fits, and shows that part (R-031)", async () => {
    answers({ textBudget: { maxChars: 40, maxBytes: null } });
    reads({ text: `${"word ".repeat(30)}END` });
    await showCard();
    expect(says(/Only part of the text will be used/)).toBe(true);
    await press("Show text to send");
    expect(document.body.textContent).not.toContain("END");
  });

  it("a post without text: says so and offers the side panel", async () => {
    reads({ text: "", hasMedia: true });
    await showCard();
    expect(says("This post has no text that Luddy can read.")).toBe(true);
    expect(screen.queryByRole("button", { name: "Draft comments" })).toBeNull();
    await press("Open the side panel");
    expect(messages("page.open-panel")).toEqual([
      expect.objectContaining({
        tab: "draft",
        source: expect.objectContaining({ text: "" }) as object,
      }),
    ]);
  });

  it("a post that is gone", async () => {
    page.read.mockReturnValue(null);
    await showCard();
    expect(says("Luddy can no longer find this post on the page.")).toBe(true);
  });

  it("without a provider: the way to the setup (R-023)", async () => {
    answers({ destination: null, textBudget: null });
    await showCard();
    expect(says("Connect an AI to use Luddy.")).toBe(true);
    await press("Open setup");
    expect(messages("page.open-setup")).toEqual([expect.objectContaining({ route: "connect" })]);
  });

  it("no answer from the worker: says so", async () => {
    refuses({ code: "E9", reason: "worker_unavailable" });
    await showCard();
    expect(screen.getByRole("alert").textContent).toContain("Luddy did not answer.");
  });

  it("a reply whose post is not visible says so, and names what it answers", async () => {
    page.kind = "reply";
    reads({ text: "", target: { role: "Commenter 1", text: "Is it so?" } }, "known");
    await showCard();
    expect(says("The original post is not visible, so drafts use this thread only.")).toBe(true);
    expect(says("Replying to: “Is it so?”")).toBe(true);
    await press("Draft replies");
    expect(requests.at(-1)).toMatchObject({
      task: "reply",
      source: { target: { text: "Is it so?" } },
    });
  });

  it("a reply without a certain target cannot be drafted", async () => {
    page.kind = "reply";
    reads({}, "uncertain");
    await showCard();
    expect(screen.queryByRole("button", { name: /^Draft / })).toBeNull();
  });
});

describe("the destination changes (RS-03)", () => {
  it("asks again, and nothing can be sent until the answer is there", async () => {
    await showCard();
    waits();
    await signal();
    expect(button("Draft comments").getAttribute("aria-disabled")).toBe("true");
    await press("Draft comments");
    expect(requests).toEqual([]);
  });

  it("shows the new line", async () => {
    await showCard();
    answers({ destination: null });
    await signal();
    expect(says("Connect an AI to use Luddy.")).toBe(true);
  });

  const OTHER = {
    ...destination,
    destinationId: "other",
    draftText: "Sends to Anthropic, model-b.",
  };
  const CHANGED = { code: "policy", reason: "destination_changed" } as const;

  it("a refusal shows the new line, although the signal was lost (AC-020d, AC-032c)", async () => {
    await showCard();
    answers({ destination: OTHER });
    await press("Draft comments");
    await fail(CHANGED);
    expect(says(OTHER.draftText)).toBe(true);
    expect(says(/settings changed, so nothing was sent/)).toBe(true);
    await press("Draft comments");
    expect(requests.at(-1)).toMatchObject({ destinationId: "other" });
  });

  it("so does a refusal for one draft, and only one question follows from each", async () => {
    await showDrafts();
    answers({ destination: OTHER });
    await press("Shorter");
    await fail(CHANGED);
    expect(says(OTHER.draftText)).toBe(true);
    expect(messages("page.view-state")).toHaveLength(2);
  });

  it("announces the new line politely, and keeps what the user wrote (AC-032a, AC-032d)", async () => {
    await showDrafts();
    await user.type(field("Draft: Add insight"), " Mine.");
    const line = screen.getByText(LINE);
    answers({ destination: OTHER });
    await signal();
    // The same element, so that a screen reader hears the change.
    expect(line.textContent).toBe(OTHER.draftText);
    expect(line.getAttribute("aria-live")).toBe("polite");
    expect(field("Draft: Add insight").value).toBe("A thought. Mine.");
  });

  it("asks again when the tab is shown, only while the card is open", async () => {
    const card = await showCard();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(messages("page.view-state")).toHaveLength(2);
    await card.fold();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(messages("page.view-state")).toHaveLength(2);
  });
});

describe("drafting", () => {
  it("one press sends one job without a tab, with the text that is shown (AC-005b)", async () => {
    await showCard();
    await press("Draft comments");
    expect(requests).toHaveLength(1);
    expect(requests[0]).not.toHaveProperty("tabId");
    expect(requests[0]).toMatchObject({
      ...{ kind: "draft", task: "comment", destinationId: "shown" },
      source: { origin: "page", text: "Small teams ship more often." },
    });
    expect(says("Writing three drafts with OpenAI, model-a")).toBe(true);
    expect(document.activeElement).toBe(button("Cancel"));
    expect(isBefore(screen.getByText(LINE), button("Cancel"))).toBe(true);
    expect(page.report).toHaveBeenLastCalledWith({ hasDrafts: false, isBusy: true });
  });

  it("Cancel says what it can cost, and the action is back with the focus", async () => {
    await showCard();
    await press("Draft comments");
    await press("Cancel");
    expect(says(/^Cancelled\./)).toBe(true);
    expect(document.activeElement).toBe(button("Draft comments"));
  });

  it("three drafts, the line above them, and the focus on the title (AC-006a)", async () => {
    await showDrafts();
    const names = screen.getAllByRole("heading", { level: 3 }).map((one) => one.textContent);
    expect(names).toEqual(["Add insight", "Ask a question", "Offer a counterpoint"]);
    expect(field("Draft: Add insight").value).toBe("A thought.");
    expect(isBefore(screen.getByText(LINE), screen.getByText("Add insight"))).toBe(true);
    expect(page.focusTitle).toHaveBeenCalledTimes(1);
    expect(page.report).toHaveBeenLastCalledWith({ hasDrafts: true, isBusy: false });
    expect(says("Luddy never posts for you.")).toBe(true);
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
  });

  it("edits survive folding and are stored at once (AC-028d)", async () => {
    const card = await showDrafts();
    await user.type(field("Draft: Add insight"), " More.");
    await card.fold();
    expect(messages("workspace.save-edit")).toEqual([
      {
        v: 1,
        type: "workspace.save-edit",
        setId: `set-${sets}`,
        draftId: "one",
        text: "A thought. More.",
      },
    ]);
    await card.openAgain();
    expect(field("Draft: Add insight").value).toBe("A thought. More.");
  });

  it("adds no listener to the window for that", async () => {
    const added = vi.spyOn(window, "addEventListener");
    await showDrafts();
    const types = added.mock.calls.map(([type]) => type);
    expect(types).not.toContain("blur");
    expect(types).not.toContain("pagehide");
  });

  it("asks before new drafts replace edits (AC-006c)", async () => {
    await showDrafts();
    await user.type(field("Draft: Add insight"), "!");
    await press("New drafts");
    const question = screen.getByRole("group", { name: "New drafts will replace your edits." });
    await user.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(document.activeElement).toBe(button("New drafts"));
    expect(requests).toHaveLength(1);
    await press("New drafts");
    await press("Replace edits");
    expect(requests.at(-1)).toMatchObject({ replaces: `set-${sets}` });
  });

  it("asks as well for edits in another card of this page, which stay there", async () => {
    const first = await showDrafts();
    const edited = `set-${sets}`;
    first.unmount();
    await showCard();
    await press("Draft comments");
    await fail({ code: "E9", reason: "edited_drafts" });
    await press("Replace edits");
    expect(requests.at(-1)).toMatchObject({ replaces: edited });
    await fail({ code: "E9", reason: "edited_drafts" });
    expect(screen.queryByRole("button", { name: "Replace edits" })).toBeNull();
    expect(says(/other drafts that you edited/)).toBe(true);
    await press("Open the side panel");
    expect(messages("page.open-panel")).toHaveLength(1);
  });

  it("a card without drafts reads the post again when it opens again", async () => {
    const card = await showCard();
    await card.fold();
    reads({ text: "The post has changed." });
    await card.openAgain();
    expect(says("The post has changed.")).toBe(true);
  });

  it("Shorter works on one draft, with a way back", async () => {
    await showDrafts();
    await press("Shorter");
    expect(requests.at(-1)).toMatchObject({ kind: "adjust", draftId: "one", text: "A thought." });
    expect(requests.at(-1)).not.toHaveProperty("tabId");
    await answer({
      type: "result",
      result: { kind: "adjust", draft: { draftId: "one", angle: "insight", text: "Short." } },
    });
    expect(field("Draft: Add insight").value).toBe("Short.");
    await press("Undo");
    expect(field("Draft: Add insight").value).toBe("A thought.");
  });
});

describe("Research this post", () => {
  const OPENED = "Research opened in the side panel";

  it("hands the post to the side panel, says so, and sends nothing (R-011)", async () => {
    await showCard();
    expect(says(OPENED)).toBe(false);
    await press("Research this post");
    expect(messages("page.open-panel")).toEqual([
      { v: 1, type: "page.open-panel", tab: "research", source: pageSource() },
    ]);
    expect(screen.getByText(OPENED).getAttribute("role")).toBe("status");
    expect(requests).toEqual([]);
  });

  it("is there beside drafts, which stay with every edit", async () => {
    await showDrafts();
    await user.type(field("Draft: Add insight"), " Mine.");
    await press("Research this post");
    expect(field("Draft: Add insight").value).toBe("A thought. Mine.");
    expect(messages("workspace.save-edit")).toHaveLength(1);
  });

  it("says when the panel did not open", async () => {
    await showCard();
    vi.mocked(sendMessage).mockResolvedValue({
      ...{ v: 1, ok: false },
      error: { code: "E9", reason: "panel_not_opened" },
    });
    await press("Research this post");
    expect(screen.getByRole("alert").textContent).toContain("That did not open.");
    expect(says(OPENED)).toBe(false);
  });

  it("needs a post: a reply whose post is not visible has nothing to check", async () => {
    page.kind = "reply";
    reads({ text: "", target: { role: "Commenter 1", text: "Is it so?" } }, "known");
    await showCard();
    expect(screen.queryByRole("button", { name: "Research this post" })).toBeNull();
  });
});

describe("errors have the page's own way on (RS-23)", () => {
  const draftAndFail = async (error: Parameters<typeof fail>[0]) => {
    await showCard();
    await press("Draft comments");
    await fail(error);
  };
  it.each([
    ["E1", "Check key", "providers/openai"],
    ["E2", "Choose a model", "providers/openai"],
    ["E3", "Switch provider", "providers"],
    ["E6", "Switch provider", "providers"],
    ["E8", "Switch provider", "providers"],
    ["E11", "Test again", "providers/openai"],
    ["E12", "Show the fix", "providers/openai"],
    ["E13", "Open settings", "providers/openai"],
  ] as const)("%s: %s", async (code, name, route) => {
    await draftAndFail({ code, reason: "made_up", provider: "openai" });
    await press(name);
    expect(messages("page.open-setup")).toEqual([expect.objectContaining({ route })]);
  });

  it.each(["E4", "E5", "E7", "E9"] as const)(
    "%s can be tried again, once per press",
    async (code) => {
      await draftAndFail({ code, reason: "made_up", provider: "openai" });
      expect(screen.queryByRole("button", { name: "Draft comments" })).toBeNull();
      expect(describedBy(button("Try again"))).toBe(LINE);
      await press("Try again");
      expect(requests).toHaveLength(2);
    },
  );

  it("E10 closes, and E14 goes on in the side panel", async () => {
    await draftAndFail({ code: "E10", reason: "refused", provider: "openai" });
    await press("Close");
    expect(page.close).toHaveBeenCalled();
    await press("Draft comments");
    await fail({ code: "E14", reason: "text_too_long" });
    await press("Edit in side panel");
    expect(messages("page.open-panel")).toEqual([
      expect.objectContaining({ tab: "draft", source: pageSource() }),
    ]);
    expect(requests).toHaveLength(2);
  });

  it("says when the way on did not open", async () => {
    answers({ destination: null, textBudget: null });
    await showCard();
    vi.mocked(sendMessage).mockResolvedValue({
      ...{ v: 1, ok: false },
      error: { code: "policy", reason: "rate_limited" },
    });
    await press("Open setup");
    expect(screen.getByRole("alert").textContent).toContain("That did not open.");
  });
});
