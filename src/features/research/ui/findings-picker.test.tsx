import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Workspace } from "@/shared/messaging/contracts";
import {
  answer,
  button,
  fail,
  messages,
  prepareDraftTab,
  press,
  requests,
  sendMessage,
  source,
  TAB,
  user,
  workspaceWith,
} from "../../../../tests/setup/draft-tab";
import {
  CLAIMS,
  claimsOnly,
  type Options,
  searchResult,
  showResearch,
  workspaceOf,
} from "../../../../tests/setup/research-tab";

const { supported, disputed, mixed, insufficient, nothing, notChecked } = CLAIMS;
const RESULT = searchResult([supported, nothing, disputed, insufficient, notChecked]);
const USE = "Use findings in a comment";
const INTENT = "panel.draft-from-findings";
const box = (name: string) => screen.getByRole("checkbox", { name });
const boxes = () => screen.queryAllByRole("checkbox").map((one) => one.parentElement?.textContent);
const show = (options: Options = {}) =>
  showResearch({ workspace: workspaceOf(RESULT), ...options });
const open = async (options: Options = {}) => {
  const view = show(options);
  await press(USE);
  return view;
};
const drafts = [
  { draftId: "one", angle: "insight", text: "A thought." },
  { draftId: "two", angle: "question", text: "A question?" },
  { draftId: "three", angle: "counterpoint", text: "Another view." },
];

beforeEach(() => {
  prepareDraftTab();
  let count = 0;
  sendMessage.mockImplementation((message: { type: string }) => {
    count += message.type === INTENT ? 1 : 0;
    const data = message.type === INTENT ? { intentId: `intent-${count}` } : {};
    return Promise.resolve({ v: 1, ok: true, data });
  });
});

describe("choosing findings (R-027)", () => {
  it("offers a box for each claim that has sources, all empty, and links are off", async () => {
    show();
    expect(boxes()).toEqual([]);
    await press(USE);
    expect(boxes()).toEqual([
      ...["Use claim 1 in the drafts", "Use claim 3 in the drafts", "Use claim 4 in the drafts"],
      "Include source links",
    ]);
    for (const one of screen.getAllByRole("checkbox")) {
      expect(one.getAttribute("aria-checked")).toBe("false");
    }
    expect(document.activeElement).toBe(box("Use claim 1 in the drafts"));
    expect(requests).toEqual([]);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it.each<[string, Options]>([
    ["claims without a search", { workspace: workspaceOf(claimsOnly()) }],
    ["no claim with a source", { workspace: workspaceOf(searchResult([nothing, notChecked])) }],
    [
      "another text above",
      {
        workspace: workspaceOf(RESULT, {
          source: source({ text: "Newer." }),
          researchSource: source(),
        }),
      },
    ],
  ])("is not offered for %s", (_name, options) => {
    show(options);
    expect(screen.queryByRole("button", { name: USE })).toBeNull();
  });

  it("nothing chosen: says so, sends nothing, and goes to the first box (AC-027d)", async () => {
    await open();
    await press("Draft with findings");
    const first = box("Use claim 1 in the drafts");
    expect(screen.getByRole("alert").textContent).toBe("Choose at least one finding.");
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute("aria-invalid")).toBe("true");
    expect(first.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(sendMessage).not.toHaveBeenCalled();

    await user.click(first);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(first.getAttribute("aria-invalid")).toBeNull();
  });

  it("the button says how many are chosen", async () => {
    await open();
    await user.click(box("Use claim 3 in the drafts"));
    expect(button("Draft with 1 finding")).toBeDefined();
    await user.click(box("Use claim 1 in the drafts"));
    expect(button("Draft with 2 findings").getAttribute("aria-describedby")).not.toBeNull();
    await user.click(box("Use claim 3 in the drafts"));
    expect(button("Draft with 1 finding")).toBeDefined();
  });

  it("Cancel closes it, and the focus is on the button that opened it", async () => {
    await open();
    await user.click(box("Use claim 1 in the drafts"));
    await press("Cancel");
    expect(boxes()).toEqual([]);
    expect(document.activeElement).toBe(button(USE));
    await press(USE);
    expect(box("Use claim 1 in the drafts").getAttribute("aria-checked")).toBe("false");
  });

  it("cannot be used beside private messages, or while a claim is checked", async () => {
    const view = show({ page: "messaging" });
    expect(button(USE).getAttribute("aria-disabled")).toBe("true");
    await view.change({ workspace: workspaceOf(RESULT) });
    await press("Check this claim");
    expect(button(USE).getAttribute("aria-disabled")).toBe("true");
  });
});

describe("drafting with them", () => {
  const draftWithTwo = async (options: Options = {}) => {
    const view = await open(options);
    // In any order: they go in the order of the list.
    await user.click(box("Use claim 3 in the drafts"));
    await user.click(box("Use claim 1 in the drafts"));
    await press("Draft with 2 findings");
    return view;
  };

  it("names the claims to the worker, and the job gets the intent only (AC-027a)", async () => {
    await draftWithTwo();
    expect(messages(INTENT)).toEqual([
      {
        ...{ v: 1, type: INTENT, tabId: TAB, researchId: "research-1" },
        ...{ claimIds: ["one", "two"], includeLinks: false },
      },
    ]);
    expect(requests).toEqual([
      expect.objectContaining({
        ...{ kind: "draft", task: "comment", tabId: TAB, source: source() },
        ...{ intentId: "intent-1", destinationId: "shown", isPartKnown: false },
      }),
    ]);
    expect(JSON.stringify(requests)).not.toMatch(/The claim|news\.example/);
  });

  it("the drafts open in Draft, with the focus on Cancel and then on them", async () => {
    await draftWithTwo();
    expect(screen.getByRole("heading", { name: "Draft a comment or reply" })).toBeDefined();
    expect(document.activeElement).toBe(button("Cancel"));
    await answer({ type: "result", result: { kind: "draft", setId: "set-1", drafts } });
    expect(document.activeElement?.textContent).toMatch(/^Drafts for/);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
  });

  it("links only if the user asks for them (AC-027b)", async () => {
    await open();
    await user.click(box("Use claim 1 in the drafts"));
    await user.click(box("Include source links"));
    await press("Draft with 1 finding");
    expect(messages(INTENT)).toEqual([expect.objectContaining({ includeLinks: true })]);
  });

  it("works with the keyboard alone", async () => {
    show();
    button(USE).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    await user.tab();
    while (document.activeElement?.textContent !== "Draft with 1 finding") await user.tab();
    await user.keyboard("{Enter}");
    expect(messages(INTENT)).toEqual([expect.objectContaining({ claimIds: ["one"] })]);
  });

  it("an intent is used once, so Try again asks for a new one", async () => {
    await draftWithTwo();
    await fail({ code: "E7", reason: "unreachable" });
    await press("Try again");
    expect(messages(INTENT)).toHaveLength(2);
    expect(requests.map(({ intentId }) => intentId)).toEqual(["intent-1", "intent-2"]);
  });

  it("if the worker refuses the choice, no job starts and the reason is shown", async () => {
    sendMessage.mockResolvedValue({
      ...{ v: 1, ok: false, error: { code: "policy", reason: "invalid_request" } },
    });
    await draftWithTwo();
    expect(requests).toEqual([]);
    expect(screen.getByRole("alert").textContent).toContain(
      "Luddy could not use this request. Nothing was sent.",
    );
  });

  it("Cancel before the worker has answered: no job starts", async () => {
    let go: (answer: unknown) => void = () => undefined;
    sendMessage.mockImplementation(() => new Promise((resolve) => (go = resolve)));
    await draftWithTwo();
    await press("Cancel");
    go({ v: 1, ok: true, data: { intentId: "intent-1" } });
    await Promise.resolve();
    expect(requests).toEqual([]);
    expect(screen.getByText(/^Cancelled\./)).toBeDefined();
  });

  it("drafts with edits are replaced only after the question (AC-006c)", async () => {
    const edited: Workspace = workspaceWith({ one: "Mine." }, { research: RESULT });
    await draftWithTwo({ workspace: edited });
    expect(sendMessage).not.toHaveBeenCalled();
    const question = screen.getByRole("group", { name: "New drafts will replace your edits." });
    expect(question.contains(document.activeElement)).toBe(true);
    await user.click(within(question).getByRole("button", { name: "Replace edits" }));
    expect(messages(INTENT)).toHaveLength(1);
    expect(requests).toEqual([
      expect.objectContaining({ intentId: "intent-1", replaces: "set-0" }),
    ]);
  });

  it("after Keep editing, new drafts are made without findings", async () => {
    const edited: Workspace = workspaceWith({ one: "Mine." }, { research: RESULT });
    await draftWithTwo({ workspace: edited });
    await press("Keep editing");
    expect(document.activeElement).toBe(button("New drafts"));
    await press("New drafts");
    await press("Replace edits");
    expect(messages(INTENT)).toEqual([]);
    expect(requests[0]).not.toHaveProperty("intentId");
  });

  it("a reply without its comment goes to the field that needs it", async () => {
    const workspace = workspaceOf(RESULT, { task: "reply" });
    await draftWithTwo({ workspace });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText("Comment you are replying to"));
  });

  it("says before sending that the text has less room beside the findings (R-031)", async () => {
    const long = searchResult([
      { ...supported, reason: "é".repeat(1_900) },
      { ...mixed, reason: "é".repeat(100) },
    ]);
    const workspace = workspaceOf(long, { source: source({ text: "word ".repeat(1_000) }) });
    await open({ workspace, budget: { maxChars: 12_000, maxBytes: 7_500 } });
    await user.click(box("Use claim 2 in the drafts"));
    expect(screen.queryByText(/^Only part of the text will be used/)).toBeNull();
    await user.click(box("Use claim 1 in the drafts"));
    const notice = screen.getByText(/^Only part of the text will be used/);
    const { id } = notice.closest("[id]") ?? {};
    expect(button("Draft with 2 findings").getAttribute("aria-describedby")).toContain(id);
    await press("Draft with 2 findings");
    expect(requests).toEqual([expect.objectContaining({ isPartKnown: true })]);
  });
});
