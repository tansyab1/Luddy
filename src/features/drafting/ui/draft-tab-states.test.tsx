/** SP1: replies, partial text, kept drafts and the page beside the panel (T-042, T-043). */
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
  user,
  workspaceWith,
} from "../../../../tests/setup/draft-tab";
import type { PostContext } from "@/shared/messaging/contracts";

const PARTIAL = /^Only part of the text will be used\./;
const NOTE = /^Public posts and comments only\./;
const LOCAL = { maxChars: 12_000, maxBytes: 600 };
const COMMENT_FIELD = "Comment you are replying to";
const OTHERS_FIELD = "Other visible comments (optional)";
const isBefore = (first: Node, second: Node) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const paste = async (name: string, text: string) => {
  await user.click(field(name));
  await user.paste(text);
};
const selected = (text: string, incomingId = "incoming-1") =>
  ({ incomingId, tab: "draft", source: source({ origin: "selection", text }) }) as const;

beforeEach(prepareDraftTab);

describe("a reply", () => {
  it("is chosen beside a comment, which stands first and is preselected", async () => {
    show();
    const [comment, reply] = screen.getAllByRole("radio");
    expect(comment?.getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByLabelText(COMMENT_FIELD)).toBeNull();
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    expect(reply?.getAttribute("aria-checked")).toBe("true");
    expect(field(COMMENT_FIELD)).toBeDefined();
    expect(button("Draft replies")).toBeDefined();
  });

  it("without its comment sends nothing and says so at that field (AC-010d)", async () => {
    show();
    await paste("Post text", "A post.");
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    await press("Draft replies");

    const target = field(COMMENT_FIELD);
    expect(document.activeElement).toBe(target);
    expect(target.getAttribute("aria-invalid")).toBe("true");
    const described = document.getElementById(target.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe("Add the comment you are replying to.");
    expect(requests).toEqual([]);

    await paste(COMMENT_FIELD, "A comment.");
    expect(target.getAttribute("aria-invalid")).toBeNull();
  });

  it("needs no post, and sends each part in its own place", async () => {
    show();
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    await paste(COMMENT_FIELD, "The comment.");
    await paste(OTHERS_FIELD, "First one.\nStill the first.\n\n\nSecond one.");
    await press("Draft replies");

    expect(requests).toEqual([
      expect.objectContaining({
        kind: "draft",
        task: "reply",
        tabId: TAB,
        source: source({
          text: "",
          target: { role: null, text: "The comment." },
          comments: [
            { role: "Commenter", text: "First one.\nStill the first." },
            { role: "Commenter", text: "Second one." },
          ],
        }),
      }),
    ]);
    expect(screen.getByText("The comment.")).toBeDefined();
  });

  it("changed back to a comment does not send the comment field that is no longer shown", async () => {
    show();
    await paste("Post text", "A post.");
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    await paste(COMMENT_FIELD, "Hidden now.");
    await user.click(screen.getByRole("radio", { name: "A comment" }));
    await press("Draft comments");
    expect(requests).toMatchObject([{ task: "comment", source: { target: null } }]);
  });

  it("that is stored comes back whole, and its drafts name the comment", async () => {
    const target = { role: "Commenter 2", text: "The comment that is answered." };
    const comments = [{ role: "Author", text: "Another one." }];
    show({
      workspace: workspaceWith({}, { task: "reply", source: source({ target, comments }) }),
    });
    expect(
      screen.getByRole("heading", { name: "Drafts for “The comment that is answered.”" }),
    ).toBeDefined();
    await user.click(screen.getAllByRole("button", { name: "Change" })[0] as HTMLElement);
    expect(field(COMMENT_FIELD).value).toBe(target.text);
    expect(field(OTHERS_FIELD).value).toBe("Another one.");
    // Text that nobody touched keeps the role that the page has given it.
    await press("Draft replies");
    expect(requests).toMatchObject([{ source: { target, comments } }]);
  });
});

describe("text that waits for the panel", () => {
  it("fills the field, and nothing is sent (AC-018a)", () => {
    show({ incoming: selected("Remote work raises output.") });
    expect(field("Post text").value).toBe("Remote work raises output.");
    expect(screen.getByText(NOTE)).toBeDefined();
    expect(requests).toEqual([]);
  });

  it("replaces the text when it arrives, but never the drafts of the text before", async () => {
    const workspace = workspaceWith({ one: "My words." });
    const { change } = show({ workspace });
    change({ workspace, incoming: selected("Newer post.") });

    expect(field("Post text").value).toBe("Newer post.");
    expect(screen.getByRole("heading", { name: "Drafts for “A stored post.”" })).toBeDefined();
    expect(field("Draft: Add insight").value).toBe("My words.");

    await user.type(field("Post text"), " Mine.");
    change({ workspace: { ...workspace }, incoming: selected("Newer post.") });
    expect(field("Post text").value).toBe("Newer post. Mine.");
  });

  it("waits for a running request, and comes after it", async () => {
    const { change } = show({ incoming: selected("First post.") });
    await press("Draft comments");
    change({ incoming: selected("Second post.", "incoming-2") });
    expect(screen.getByText("First post.")).toBeDefined();
    await press("Cancel");
    expect(field("Post text").value).toBe("Second post.");
  });

  it("from the page itself needs no note until the user changes it", async () => {
    const incoming = {
      ...selected("A post."),
      source: source({ origin: "page", text: "A post." }),
    };
    show({ incoming });
    expect(screen.queryByText(NOTE)).toBeNull();
    await user.type(field("Post text"), "!");
    expect(screen.getByText(NOTE)).toBeDefined();
  });

  it("from a private page is not there, and the panel says why (AC-024c)", () => {
    const { change } = show({ incoming: { ...selected(""), source: null } });
    expect(
      screen.getByText(
        "Luddy is off on LinkedIn pages with private messages. The selected text was not used.",
      ),
    ).toBeDefined();
    expect(field("Post text").value).toBe("");
    change({ incoming: selected("Public text.", "incoming-2") });
    expect(screen.queryByText(/The selected text was not used/)).toBeNull();
  });
});

describe("text of the card in the page (M1)", () => {
  const QUESTION = "The new text will replace yours.";
  const ofCard = (change: Partial<PostContext> = {}, incomingId = "incoming-9") => ({
    ...{ incomingId, tab: "draft" as const },
    source: source({ origin: "page", text: "The post of the card.", ...change }),
  });
  const target = { role: null, text: "A selected comment." };

  it("does not replace what the user has typed without a question", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    change({ incoming: ofCard() });
    expect(field("Post text").value).toBe("My words.");
    const question = screen.getByRole("group", { name: QUESTION });
    expect(
      within(question)
        .getAllByRole("button")
        .map((one) => one.textContent),
    ).toEqual(["Keep my text", "Use new text"]);
    await press("Keep my text");
    expect(field("Post text").value).toBe("My words.");
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(document.activeElement).toBe(field("Post text"));
    // The same text does not ask twice.
    change({ workspace: null, incoming: ofCard() });
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it("comes when the user says so", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    change({ incoming: ofCard({ text: "", target, origin: "selection" }) });
    expect(field("Post text").value).toBe("My words.");
    await press("Use new text");
    expect(field(COMMENT_FIELD).value).toBe("A selected comment.");
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(document.activeElement).toBe(field("Post text"));
  });

  it("a post does not empty the comment that the user has typed for a reply", async () => {
    const { change } = show();
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    await paste(COMMENT_FIELD, "The comment I answer.");
    change({ incoming: ofCard({ origin: "selection" }) });
    await press("Use new text");
    expect(field("Post text").value).toBe("The post of the card.");
    expect(field(COMMENT_FIELD).value).toBe("The comment I answer.");
  });

  it("a comment that belongs to another post goes with that post", async () => {
    const { change } = show();
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    await paste("Post text", "My words.");
    await paste(COMMENT_FIELD, "The comment I answer.");
    change({ incoming: ofCard({ origin: "selection" }) });
    await press("Use new text");
    expect(field(COMMENT_FIELD).value).toBe("");
  });

  it("asks also after a request that ran when it came", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    await press("Draft comments");
    change({ incoming: ofCard() });
    expect(screen.queryByText(QUESTION)).toBeNull();
    await press("Cancel");
    expect(screen.getByRole("group", { name: QUESTION })).toBeDefined();
    expect(field("Post text").value).toBe("My words.");
  });

  it.each([
    ["nothing was typed", null],
    ["the typed text is stored with its drafts", "Typed before."],
  ])("needs no question if %s", async (_, typed) => {
    const { change } = show();
    if (typed) await paste("Post text", typed);
    const workspace = typed ? workspaceWith({}, { source: source({ text: typed }) }) : null;
    change({ workspace, incoming: ofCard() });
    expect(field("Post text").value).toBe("The post of the card.");
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it("empty text changes nothing, neither typed nor stored text", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    change({ incoming: ofCard({ text: "" }) });
    expect(field("Post text").value).toBe("My words.");
    expect(screen.queryByText(QUESTION)).toBeNull();
  });

  it("empty text does not hide the work that is stored when the panel opens", () => {
    show({ workspace: workspaceWith(), incoming: ofCard({ text: " " }) });
    expect(screen.getByRole("heading", { name: "Drafts for “A stored post.”" })).toBeDefined();
    expect(screen.queryByLabelText("Post text")).toBeNull();
  });

  it("cannot be answered while a request runs, and asks again afterwards", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    change({ incoming: selected("Selected text.") });
    expect(screen.getByRole("group", { name: QUESTION })).toBeDefined();
    await press("Draft comments");
    expect(screen.queryByText(QUESTION)).toBeNull();
    await press("Cancel");
    await press("Use new text");
    expect(field("Post text").value).toBe("Selected text.");
  });

  it("needs no question if there is no typed text, only another task", async () => {
    const { change } = show();
    await user.click(screen.getByRole("radio", { name: "A reply" }));
    change({ incoming: selected("Selected text.") });
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(field("Post text").value).toBe("Selected text.");
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "A reply" }).ariaChecked).toBe(
      "true",
    );
  });

  it("a right-click asks too, and brings its text at once if nothing was typed", async () => {
    const { change } = show();
    change({ incoming: selected("Selected text.") });
    expect(field("Post text").value).toBe("Selected text.");
    await paste("Post text", " My words.");
    change({ incoming: selected("Other text.", "incoming-2") });
    expect(field("Post text").value).toBe("Selected text. My words.");
    expect(screen.getByRole("group", { name: QUESTION })).toBeDefined();
    await press("Use new text");
    expect(field("Post text").value).toBe("Other text.");
  });
});

describe("work that another place has stored", () => {
  it("fills a form that nobody has touched", () => {
    const { change } = show();
    change({ workspace: workspaceWith({}, { draftSet: null }) });
    expect(field("Post text").value).toBe("A stored post.");
  });

  it("does not replace what the user has typed (L2)", async () => {
    const { change } = show();
    await paste("Post text", "My words.");
    change({ workspace: workspaceWith() });
    expect(field("Post text").value).toBe("My words.");
  });
});

describe("text that is too long", () => {
  it("is announced before sending, stands between note and destination, and stays whole", async () => {
    const text = `${"x".repeat(29_990)}THE END`;
    show({ incoming: selected(text) });
    const notice = screen.getByText(PARTIAL);
    expect(field("Post text").value).toBe(text);
    expect(isBefore(screen.getByText(NOTE), notice)).toBe(true);
    expect(isBefore(notice, screen.getByText("Sends to OpenAI, model-a."))).toBe(true);

    await press("Edit text");
    expect(document.activeElement).toBe(field("Post text"));
    await press("Draft comments");
    expect(requests).toMatchObject([{ isPartKnown: true, source: { text } }]);
    expect(screen.getByText(PARTIAL)).toBeDefined();
  });

  it("depends on the model, and the worker is told only of a notice that was shown", async () => {
    const { change } = show({ incoming: selected("y".repeat(700)) });
    expect(screen.queryByText(PARTIAL)).toBeNull();
    await press("Draft comments");
    expect(requests).toMatchObject([{ isPartKnown: false }]);
    await press("Cancel");
    change({ incoming: selected("y".repeat(700)), budget: LOCAL });
    expect(screen.getByText(PARTIAL)).toBeDefined();
  });

  it("counts the other comments too, also more or longer ones than one request can hold", async () => {
    show();
    await paste("Post text", "A post.");
    await paste(OTHERS_FIELD, Array.from({ length: 21 }, (_, index) => `c${index}`).join("\n\n"));
    expect(screen.getByText(PARTIAL)).toBeDefined();
    await press("Draft comments");
    const [{ source: sent, isPartKnown }] = requests as [
      { source: { comments: object[] }; isPartKnown: boolean },
    ];
    expect(sent.comments).toHaveLength(20);
    expect(isPartKnown).toBe(true);
  });

  it("says when only writing samples are left out (AC-031b)", () => {
    const notice = "Your writing samples were left out to make room.";
    const incoming = selected("y".repeat(300));
    const { change } = show({ incoming, budget: LOCAL, samples: ["s".repeat(400)] });
    expect(screen.getByText(notice)).toBeDefined();
    expect(screen.queryByText(PARTIAL)).toBeNull();
    change({ incoming, samples: ["s".repeat(400)] });
    expect(screen.queryByText(notice)).toBeNull();
  });

  it("E14 leads to the text, and is never tried again as it is (AC-031d)", async () => {
    show({ incoming: selected("A post.") });
    await press("Draft comments");
    await fail({ code: "E14", reason: "text_too_long" });
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await press("Edit text");
    expect(document.activeElement).toBe(field("Post text"));
    expect(field("Post text").value).toBe("A post.");
  });
});

describe("the page beside the panel", () => {
  it("with private messages: Luddy is off, and nothing can be sent", async () => {
    show({ page: "messaging", workspace: workspaceWith() });
    expect(screen.getByText("Luddy is off on LinkedIn pages with private messages.")).toBeDefined();
    expect(button("New drafts").getAttribute("aria-disabled")).toBe("true");
    expect(button("Shorter").getAttribute("aria-disabled")).toBe("true");
    await press("New drafts");
    await press("Shorter");
    await user.click(screen.getAllByRole("button", { name: "Change" })[0] as HTMLElement);
    await press("Draft comments");
    expect(requests).toEqual([]);
    // Drafts that are there stay usable.
    await press("Copy");
    expect(screen.getByText(/^Copied\./)).toBeDefined();
  });

  it("that Luddy does not recognise: text can still be pasted", async () => {
    show({ page: "unrecognised" });
    expect(
      screen.getByText(
        "Luddy does not recognise this page. LinkedIn may have changed. You can still select or paste text here.",
      ),
    ).toBeDefined();
    await paste("Post text", "A post.");
    await press("Draft comments");
    expect(requests).toHaveLength(1);
  });

  it.each(["unknown", "supported"] as const)("%s: no notice", (page) => {
    show({ page });
    expect(screen.queryByText(/^Luddy (?:is off|does not)/)).toBeNull();
  });
});

describe("kept drafts", () => {
  it("name their text and can be copied (AC-033a)", () => {
    show({ workspace: workspaceWith() });
    const region = screen.getByRole("region", { name: "Drafts for “A stored post.”" });
    expect(within(region).getByRole("button", { name: "Copy" })).toBeDefined();
    expect(within(region).getByRole("button", { name: "Discard" })).toBeDefined();
  });

  it("are discarded only after a question, whose first answer keeps them", async () => {
    show({ workspace: workspaceWith() });
    await press("Discard");
    const question = screen.getByRole("group", { name: /^These drafts will be deleted/ });
    const [first, second] = within(question).getAllByRole("button");
    expect([first?.textContent, second?.textContent]).toEqual(["Keep drafts", "Discard drafts"]);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button("Discard"));
    expect(messages("workspace.discard")).toEqual([]);

    await press("Discard");
    await press("Discard drafts");
    expect(messages("workspace.discard")).toEqual([
      { v: 1, type: "workspace.discard", tabId: TAB },
    ]);
    await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
    expect(onStored).toHaveBeenCalled();
    expect(document.activeElement).toBe(field("Post text"));
    expect(screen.getByText("The drafts were deleted.")).toBeDefined();
  });

  it("stay if they cannot be deleted, and the panel says so", async () => {
    const { sendMessage } = await import("../../../../tests/setup/draft-tab");
    show({ workspace: workspaceWith() });
    await press("Discard");
    sendMessage.mockResolvedValueOnce({
      v: 1,
      ok: false,
      error: { code: "E9", reason: "storage" },
    });
    await press("Discard drafts");
    expect(await screen.findByText("The drafts could not be deleted. Try again.")).toBeDefined();
    expect(field("Draft: Add insight")).toBeDefined();
    await press("Discard drafts");
    await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
  });
});

it("a cancelled request leaves the text open to be sent again", async () => {
  show({ incoming: selected("A post.") });
  await press("Draft comments");
  await press("Cancel");
  expect(field("Post text").value).toBe("A post.");
  await press("Draft comments");
  await answer({ type: "progress", step: "drafting" });
  expect(requests).toHaveLength(2);
});
