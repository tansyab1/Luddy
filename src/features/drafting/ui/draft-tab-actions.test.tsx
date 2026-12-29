/** SP1: shorter, tone, undo, new drafts and gaps (T-044). */
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  answer,
  button,
  fail,
  field,
  messages,
  onStored,
  prepareDraftTab,
  press,
  requests,
  show,
  source,
  TAB,
  TEXTS,
  user,
  workspaceWith,
  writeText,
} from "../../../../tests/setup/draft-tab";

const INSIGHT = "Draft: Add insight";
const QUESTION = "Draft: Ask a question";
const E7 = { code: "E7", reason: "too_many", provider: "openai" } as const;
const adjusted = (text: string, draftId = "one", angle = "insight") =>
  answer({ type: "result", result: { kind: "adjust", draft: { draftId, angle, text } } });
const openRow = (name: string) => user.click(button(name));
const newSet = {
  kind: "draft",
  setId: "set-1",
  drafts: [
    { draftId: "n1", angle: "insight", text: "New thought." },
    { draftId: "n2", angle: "question", text: "New question?" },
    { draftId: "n3", angle: "counterpoint", text: "New view." },
  ],
};

beforeEach(prepareDraftTab);

describe("Shorter", () => {
  it("sends the text on the screen once, with the text it came from (AC-006a)", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    expect(requests).toEqual([
      {
        v: 1,
        requestId: expect.any(String) as string,
        kind: "adjust",
        tabId: TAB,
        destinationId: "shown",
        draftId: "one",
        text: "My own words.",
        change: { kind: "shorten" },
        source: source(),
        isPartKnown: false,
      },
    ]);
  });

  it("warns if the new text repeats a writing sample", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    const draft = { draftId: "one", angle: "insight", text: "Copied.", quotesSample: true };
    await answer({ type: "result", result: { kind: "adjust", draft } });

    const announced = screen.getByText("Shortened.").closest("[role=status]");
    expect(announced?.textContent).toMatch(/may repeat words from one of your writing samples/);
    expect(screen.getAllByText(/may repeat words/)).toHaveLength(2);
    await openRow("Ask a question");
    expect(screen.queryByText(/may repeat words/)).toBeNull();
  });

  it("makes only its own row busy, and Undo brings the text back", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    expect(document.activeElement).toBe(button("Cancel"));
    expect(field(INSIGHT).getAttribute("aria-busy")).toBe("true");
    expect(field(INSIGHT).readOnly).toBe(true);
    await openRow("Ask a question");
    expect(field(QUESTION).getAttribute("aria-busy")).toBeNull();
    await user.type(field(QUESTION), "!");
    expect(field(QUESTION).value).toBe(`${TEXTS.question}!`);
    // One request at a time.
    expect(button("Shorter").getAttribute("aria-disabled")).toBe("true");

    await openRow("Add insight");
    await adjusted("Short.");
    expect(field(INSIGHT).value).toBe("Short.");
    expect(screen.getByText("Shortened.")).toBeDefined();
    expect(requests).toHaveLength(1);

    await press("Undo");
    expect(field(INSIGHT).value).toBe("My own words.");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(document.activeElement).toBe(field(INSIGHT));
    await waitFor(() =>
      expect(messages("workspace.save-edit")).toContainEqual(
        expect.objectContaining({ draftId: "one", text: "My own words." }),
      ),
    );
    await openRow("Ask a question");
    expect(field(QUESTION).value).toBe(`${TEXTS.question}!`);
  });

  it("gives the focus back to its button, not to somebody who has moved on", async () => {
    show({ workspace: workspaceWith() });
    await press("Shorter");
    await adjusted("Short.");
    expect(document.activeElement).toBe(button("Shorter"));

    await press("Shorter");
    await openRow("Offer a counterpoint");
    await adjusted("Shorter still.");
    expect(document.activeElement).toBe(button("Offer a counterpoint"));
  });

  it("offers no Undo while the next change runs, so the user's words cannot be lost", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    await adjusted("Short.");
    await press("Shorter");
    expect(screen.getByText("Shortened.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(document.activeElement).toBe(button("Cancel"));

    await press("Cancel");
    expect(document.activeElement).toBe(button("Shorter"));
    await press("Undo");
    expect(field(INSIGHT).value).toBe("My own words.");
  });

  it("offers no Undo while the tone changes, and afterwards the one for that change", async () => {
    show({ workspace: workspaceWith() });
    await press("Shorter");
    await adjusted("Short.");
    await press("Change tone");
    await user.click(screen.getByRole("radio", { name: "Warmer" }));
    await press("Apply");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    // Another row can be read meanwhile, and nothing there takes the change back either.
    await openRow("Ask a question");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();

    await openRow("Add insight");
    await adjusted("Short and warm.");
    await press("Undo");
    expect(field(INSIGHT).value).toBe("Short.");
  });

  it("stores text that waits before it sends, so nothing older arrives after the result", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    await adjusted("Short.");
    await press("Undo");
    await press("Shorter");
    const saved = [expect.objectContaining({ draftId: "one", text: "My own words." }) as unknown];
    expect(messages("workspace.save-edit")).toEqual(saved);

    await adjusted("Short again.");
    // Leaving the panel sends whatever still waits.
    window.dispatchEvent(new Event("blur"));
    expect(messages("workspace.save-edit")).toEqual(saved);
    expect(field(INSIGHT).value).toBe("Short again.");
  });

  it("that fails keeps the edits, and says why under that row (AC-006d)", async () => {
    show({ workspace: workspaceWith({ one: "My own words." }) });
    await press("Shorter");
    await fail(E7);
    expect(field(INSIGHT).value).toBe("My own words.");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("OpenAI asks you to slow down.");
    expect(alert.contains(document.activeElement)).toBe(true);
    expect(alert.closest("[data-slot=accordion]")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    await press("Try again");
    expect(requests).toHaveLength(2);
    expect(requests[1]).toMatchObject({ change: { kind: "shorten" }, text: "My own words." });
  });

  it("of a draft that is too long leads to that draft", async () => {
    show({ workspace: workspaceWith() });
    await press("Shorter");
    await fail({ code: "E14", reason: "text_too_long" });
    await press("Edit draft");
    expect(document.activeElement).toBe(field(INSIGHT));
    expect(requests).toHaveLength(1);
  });

  it("that is cancelled changes nothing and says what it may cost", async () => {
    show({ workspace: workspaceWith() });
    await press("Shorter");
    await press("Cancel");
    expect(field(INSIGHT).value).toBe(TEXTS.insight);
    expect(screen.getByText(/^Cancelled\. The provider may still charge/)).toBeDefined();
    expect(document.activeElement).toBe(button("Shorter"));
  });

  it("tells before sending if text must be left out for it", () => {
    const text = "p".repeat(500);
    const options = {
      workspace: workspaceWith({ one: "d".repeat(300) }, { source: source({ text }) }),
      budget: { maxChars: 12_000, maxBytes: 600 },
    };
    show(options);
    expect(screen.getByText(/^Only part of the text will be used\./)).toBeDefined();
  });

  it("cannot be used on an empty draft", async () => {
    show({ workspace: workspaceWith() });
    await user.clear(field(INSIGHT));
    await press("Shorter");
    expect(requests).toEqual([]);
  });
});

describe("Change tone", () => {
  it("sends only after Apply, by keyboard alone (AC-006b)", async () => {
    show({ workspace: workspaceWith() });
    button("Change tone").focus();
    expect(button("Change tone").getAttribute("aria-expanded")).toBe("false");
    await user.keyboard("{Enter}");
    expect(button("Change tone").getAttribute("aria-expanded")).toBe("true");
    const tones = screen.getByRole("radiogroup", { name: "New tone" });
    const options = within(tones).getAllByRole("radio");
    expect(options.map((one) => one.getAttribute("aria-checked"))).toEqual(
      Array.from({ length: 4 }, () => "false"),
    );
    expect(document.activeElement).toBe(options[0]);
    // To the second one and back again.
    for (const [key, name] of [
      ["ArrowDown", "More direct"],
      ["ArrowUp", "Warmer"],
    ] as const) {
      await user.keyboard(`{${key}>}`);
      await waitFor(() =>
        expect(screen.getByRole("radio", { name }).getAttribute("aria-checked")).toBe("true"),
      );
      await user.keyboard(`{/${key}}`);
    }
    expect(requests).toEqual([]);
    await user.tab();
    expect(document.activeElement).toBe(button("Apply"));
    await user.keyboard("{Enter}");
    expect(requests).toMatchObject([
      { draftId: "one", change: { kind: "tone", tone: "warmer" }, text: TEXTS.insight },
    ]);

    await adjusted("A warm thought.");
    expect(field(INSIGHT).value).toBe("A warm thought.");
    expect(screen.getByText("Tone changed.")).toBeDefined();
    expect(screen.queryByRole("radiogroup", { name: "New tone" })).toBeNull();
    expect(document.activeElement).toBe(button("Change tone"));
    await openRow("Offer a counterpoint");
    expect(field("Draft: Offer a counterpoint").value).toBe(TEXTS.counterpoint);
  });

  it("without a choice says so and sends nothing; Esc closes it", async () => {
    show({ workspace: workspaceWith() });
    await press("Change tone");
    await press("Apply");
    expect(screen.getByText("Choose a tone first.")).toBeDefined();
    expect(requests).toEqual([]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("radiogroup", { name: "New tone" })).toBeNull();
    expect(document.activeElement).toBe(button("Change tone"));
  });
});

describe("New drafts", () => {
  it("replaces drafts that nobody has edited at once", async () => {
    show({ workspace: workspaceWith() });
    await press("New drafts");
    expect(requests).toMatchObject([{ kind: "draft", source: source() }]);
    expect(requests[0]).not.toHaveProperty("replaces");
  });

  it("asks before it replaces edits, and keeping them comes first (AC-006c)", async () => {
    show({ workspace: workspaceWith({ two: "My question." }) });
    await press("New drafts");
    const question = screen.getByRole("group", { name: "New drafts will replace your edits." });
    expect(question.contains(document.activeElement)).toBe(true);
    const names = within(question)
      .getAllByRole("button")
      .map((one) => one.textContent);
    expect(names).toEqual(["Keep editing", "Replace edits"]);
    expect(requests).toEqual([]);

    await press("Keep editing");
    expect(screen.queryByRole("group", { name: /replace your edits/ })).toBeNull();
    expect(document.activeElement).toBe(button("New drafts"));
    await press("New drafts");
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button("New drafts"));
    expect(requests).toEqual([]);

    await press("New drafts");
    await press("Replace edits");
    expect(requests).toMatchObject([{ kind: "draft", replaces: "set-0" }]);
    expect(document.activeElement).toBe(button("Cancel"));
    await answer({ type: "result", result: newSet });
    expect(field(INSIGHT).value).toBe("New thought.");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: /^Drafts for/ }));
  });

  it.each([
    ["the button below a changed text", false],
    ["Try again after an error", true],
  ])("asks too for %s", async (_name, isAfterError) => {
    show({ workspace: workspaceWith(isAfterError ? {} : { one: "Mine." }) });
    await user.click(screen.getAllByRole("button", { name: "Change" })[0] as HTMLElement);
    if (isAfterError) {
      await press("Draft comments");
      await fail(E7);
      await user.type(field(INSIGHT), " Mine.");
      await press("Try again");
    } else {
      await press("Draft comments");
    }
    expect(requests).toHaveLength(isAfterError ? 1 : 0);
    await press("Keep editing");
    expect(field(INSIGHT).value).toContain("Mine.");
    expect(document.activeElement).toBe(button(isAfterError ? "Try again" : "Draft comments"));
  });

  it("asks also after Shorter, because the user's words are in that text", async () => {
    show({ workspace: workspaceWith({ one: "Mine." }) });
    await press("Shorter");
    await adjusted("M.");
    await press("New drafts");
    expect(screen.getByRole("group", { name: /replace your edits/ })).toBeDefined();
    expect(requests).toHaveLength(1);
  });

  it("asks if the worker found edits from another place, and reads them", async () => {
    show({ workspace: workspaceWith() });
    await press("New drafts");
    onStored.mockClear();
    await fail({ code: "E9", reason: "edited_drafts" });
    expect(onStored).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("group", { name: /replace your edits/ })).toBeDefined();
  });

  it("does not ask when an edit was taken back", async () => {
    show({ workspace: workspaceWith() });
    await user.type(field(INSIGHT), "x{Backspace}");
    await press("New drafts");
    expect(requests).toHaveLength(1);
  });
});

describe("a gap", () => {
  const openGap = async () => {
    show({ workspace: workspaceWith() });
    await openRow("Ask a question");
  };
  const selection = () => {
    const { value, selectionStart, selectionEnd } = field(QUESTION);
    return value.slice(selectionStart, selectionEnd);
  };

  it("is named at its draft, and Go to it selects it (AC-005c)", async () => {
    await openGap();
    const notice = screen.getByText("Fill one gap before you use this: [your own example]");
    expect(field(QUESTION).getAttribute("aria-describedby")?.split(" ")).toContain(notice.id);
    await press("Go to it");
    expect(document.activeElement).toBe(field(QUESTION));
    expect(selection()).toBe("[your own example]");
    await user.keyboard("my last project");
    expect(field(QUESTION).value).toBe("A question with my last project?");
    expect(screen.queryByText(/^Fill one gap/)).toBeNull();
  });

  it("stops Copy until the user decides (AC-005b)", async () => {
    await openGap();
    await press("Copy");
    const question = screen.getByRole("group", { name: "This draft still has a gap." });
    const names = within(question)
      .getAllByRole("button")
      .map((one) => one.textContent);
    expect(names).toEqual(["Fill it in", "Copy anyway"]);
    expect(writeText).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button("Copy"));
    await press("Copy");
    await press("Fill it in");
    expect(selection()).toBe("[your own example]");
    expect(writeText).not.toHaveBeenCalled();

    await press("Copy");
    await press("Copy anyway");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(TEXTS.question);
    expect(document.activeElement).toBe(button("Copy"));
  });

  it("does not stop the other drafts", async () => {
    show({ workspace: workspaceWith() });
    await press("Copy");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(TEXTS.insight);
  });

  it("several gaps are counted", async () => {
    show({ workspace: workspaceWith({ one: "[one gap] and [another gap]" }) });
    expect(screen.getByText("Fill 2 gaps before you use this: [one gap]")).toBeDefined();
    await press("Go to it");
    expect(field(INSIGHT).selectionEnd).toBe("[one gap]".length);
  });
});
