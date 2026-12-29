import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Destination, JobEvent, Workspace } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { createFakePort } from "../../../../tests/setup/fake-port";
import { DraftTab } from "./draft-tab";
import { useDraftWork } from "./use-draft-work";

const TAB = 7;
const destination: Destination = {
  destinationId: "shown",
  providerLabel: "OpenAI",
  model: "model-a",
  draftText: "Sends to OpenAI, model-a.",
  researchText: "Sends to OpenAI, model-a, including its web search.",
  icon: "cloud",
};
const drafts = [
  { draftId: "one", angle: "insight", text: "A thought with <b>signs</b>." },
  { draftId: "two", angle: "question", text: "A question?" },
  { draftId: "three", angle: "counterpoint", text: "Another view." },
] as const;
const result = { kind: "draft", setId: "set-1", drafts };
const stored: Workspace = {
  task: "comment",
  source: {
    origin: "pasted",
    text: "A stored post.",
    target: null,
    comments: [],
    isShortened: false,
    hasMedia: false,
  },
  draftSet: {
    setId: "set-0",
    isUsed: false,
    drafts: drafts.map((one) => ({ ...one, editedText: null })),
  },
  research: null,
};
const LABELS = ["Add insight", "Ask a question", "Offer a counterpoint"];

let ports: ReturnType<typeof createFakePort>[] = [];
let requests: Record<string, unknown>[] = [];
const sendMessage = vi.fn();
const writeText = vi.fn();
const requestAccess = vi.fn();
const onOpenApp = vi.fn();
const onStored = vi.fn();

const Tab = ({ workspace }: { workspace: Workspace | null }) => {
  const work = useDraftWork({
    ...{ tabId: TAB, workspace, destination, onStored },
    incoming: null,
    budget: { maxChars: 12_000, maxBytes: null },
    isOff: false,
  });
  return <DraftTab work={work} destination={destination} page="unknown" onOpenApp={onOpenApp} />;
};
const show = (workspace: Workspace | null = null) =>
  render(<Tab workspace={workspace} />, { wrapper: StrictMode });
const user = () =>
  userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms), writeToClipboard: false });
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => user().click(button(name));
/** The one at the excerpt. The second one belongs to the destination. */
const changeText = () => {
  const [first] = screen.getAllByRole("button", { name: "Change" });
  if (!first) throw new Error("the text is not folded");
  return first;
};
const field = () => screen.getByLabelText<HTMLTextAreaElement>("Post text");
/** The job answers with this event. */
const answer = (fields: object) =>
  act(async () => {
    const event = { v: 1, requestId: requests.at(-1)?.requestId, ...fields } as JobEvent;
    ports.at(-1)?.worker.postMessage(event);
    await Promise.resolve();
  });
const fail = (error: AppError) => answer({ type: "error", error });
const start = async (text = "A made-up post.") => {
  await user().type(field(), text);
  await press("Draft comments");
};
const showDrafts = async () => {
  show();
  await start();
  await answer({ type: "result", result });
};
const messages = (type: string) =>
  sendMessage.mock.calls
    .map(([message]) => message as { type: string })
    .filter((one) => one.type === type);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const stubClipboard = () =>
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(writeText as () => Promise<void>);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  ports = [];
  requests = [];
  for (const mock of [sendMessage, writeText, requestAccess, onOpenApp, onStored]) mock.mockReset();
  sendMessage.mockResolvedValue({ v: 1, ok: true, data: {} });
  writeText.mockResolvedValue(undefined);
  requestAccess.mockResolvedValue(true);
  const connect = ({ name }: { name: string }) => {
    const port = createFakePort(undefined, name);
    port.worker.onMessage.addListener((request: Record<string, unknown>) => {
      requests.push(request);
    });
    ports.push(port);
    return port.screen;
  };
  vi.stubGlobal("chrome", {
    runtime: { connect, sendMessage },
    permissions: { request: requestAccess },
  });
  userEvent.setup();
  stubClipboard();
});
afterEach(() => vi.useRealTimers());

describe("source links that had no room", () => {
  const ONE = "1 source link was left out because it does not fit.";

  it("are named beside the new drafts, and announced with them", async () => {
    show();
    await start();
    await answer({ type: "result", result: { ...result, linksLeftOut: 1 } });

    const heading = screen.getByRole("heading", { name: /^Drafts for/ });
    expect(heading.nextElementSibling?.textContent).toBe(ONE);
    const announced = screen.getByText(`Three drafts are ready. ${ONE}`);
    expect(announced.getAttribute("role")).toBe("status");
  });

  it("are named again when the panel opens later, and nothing is said without one", () => {
    const draftSet = stored.draftSet && { ...stored.draftSet, links: { added: [], leftOut: 2 } };
    const { unmount } = show({ ...stored, draftSet });
    expect(screen.getByText("2 source links were left out because they do not fit.")).toBeDefined();
    unmount();
    show(stored);
    expect(screen.queryByText(/left out/)).toBeNull();
  });
});

describe("a draft that repeats a writing sample", () => {
  const NOTICE = /^This draft may repeat words from one of your writing samples\./;

  it("is announced with three new drafts, by its name", async () => {
    show();
    await start();
    const drafts = result.drafts.map((one, index) =>
      index === 1 ? { ...one, quotesSample: true as const } : one,
    );
    await answer({ type: "result", result: { ...result, drafts } });

    const announced = screen.getByText(/^Three drafts are ready\./);
    expect(announced.getAttribute("role")).toBe("status");
    expect(announced.textContent).toMatch(/\. Ask a question: This draft may repeat words /);
  });

  it("does not announce three new drafts again when one of them is changed", async () => {
    show();
    await start();
    await answer({ type: "result", result });
    const announced = screen.getByText("Three drafts are ready.");
    await user().click(screen.getByRole("button", { name: "Shorter" }));
    const [first] = result.drafts;
    await answer({
      type: "result",
      result: { kind: "adjust", draft: { ...first, text: "Shorter words.", quotesSample: true } },
    });

    expect(screen.getAllByText(NOTICE)).not.toHaveLength(0);
    expect(announced.textContent).toBe("Three drafts are ready.");
  });

  it("says so at the draft, and its field refers to it", () => {
    const draftSet = stored.draftSet && {
      ...stored.draftSet,
      drafts: stored.draftSet.drafts.map((one, index) =>
        index === 0 ? { ...one, quotesSample: true as const } : one,
      ),
    };
    const { unmount } = show({ ...stored, draftSet });
    const notice = screen.getByText(NOTICE);
    const describedBy = screen
      .getByRole("textbox", { name: "Draft: Add insight" })
      .getAttribute("aria-describedby");
    expect(describedBy?.split(" ")).toContain(notice.id);
    unmount();
    show(stored);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe("before drafting", () => {
  it("explains what to do, and shows note and destination before the button", () => {
    show();

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Draft a comment or reply");
    expect(screen.getByText(/^Select a post's text on LinkedIn, right-click/)).toBeDefined();
    const note = screen.getByText(/^Public posts and comments only\./);
    const line = screen.getByText("Sends to OpenAI, model-a.");
    const action = button("Draft comments");
    expect(action.getAttribute("aria-describedby")?.split(" ")).toEqual([line.id, note.id]);
    for (const [before, after] of [
      [field(), note],
      [note, line],
      [line, action],
    ] as const) {
      expect(before.compareDocumentPosition(after)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it("Change at the destination opens the provider settings", async () => {
    show();
    await press("Change");

    expect(onOpenApp).toHaveBeenCalledExactlyOnceWith("providers");
  });

  it.each(["", "  "])(
    "without text (%j) it says what is missing and sends nothing",
    async (typed) => {
      show();
      if (typed) await user().type(field(), typed);
      await press("Draft comments");

      // The focus moves to the field, which refers to the message, so it is read once.
      const message = screen.getByText("Add the post text first.");
      expect(field().getAttribute("aria-describedby")).toBe(message.id);
      expect(field().getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(field());
      expect(requests).toEqual([]);

      await user().type(field(), "A");
      expect(message.isConnected).toBe(false);
    },
  );
});

describe("while the drafts are written", () => {
  it("sends one request with the shown destination and only the text on the screen", async () => {
    show();
    await start();

    expect(requests).toEqual([
      expect.objectContaining({
        kind: "draft",
        task: "comment",
        tabId: TAB,
        destinationId: "shown",
        source: { ...stored.source, text: "A made-up post." },
      }),
    ]);
  });

  it("names the model, shows the three real labels, and gives the focus to Cancel", async () => {
    show();
    await start();

    expect(screen.getByText("Writing three drafts with OpenAI, model-a")).toBeDefined();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(
      LABELS.map((label, index) => `${index + 1}${label}`),
    );
    expect(document.activeElement).toBe(button("Cancel"));
    expect(screen.queryByRole("button", { name: "Draft comments" })).toBeNull();
    expect(screen.queryByLabelText("Post text")).toBeNull();
    expect(screen.getByText("A made-up post.").tagName).toBe("BLOCKQUOTE");
    expect(screen.getByText("Sends to OpenAI, model-a.")).toBeDefined();
  });

  it("after 10 seconds it says that it is still working", async () => {
    const words = "Still working. Local models can take longer.";
    show();
    await start();
    await wait(9_000);
    expect(screen.queryByText(words)).toBeNull();
    await wait(1_100);

    expect(screen.getByText(words)).toBeDefined();
  });

  it("Cancel ends the job, keeps the text and says what it may cost", async () => {
    show();
    await start();
    const closed = vi.fn();
    ports[0]?.worker.onDisconnect.addListener(closed);
    await press("Cancel");

    expect(closed).toHaveBeenCalledOnce();
    expect(
      screen.getByText("Cancelled. The provider may still charge for work already done."),
    ).toBeDefined();
    expect(field().value).toBe("A made-up post.");
    expect(document.activeElement).toBe(button("Draft comments"));
  });
});

describe("the drafts", () => {
  it("are three rows named by angle, with the first one open, as plain text", async () => {
    await showDrafts();

    const rows = screen.getAllByRole("heading", { level: 3 });
    expect(rows.map((row) => row.textContent)).toEqual(LABELS);
    expect(
      rows.map((row) => within(row).getByRole("button").getAttribute("aria-expanded")),
    ).toEqual(["true", "false", "false"]);
    expect(screen.getByLabelText<HTMLTextAreaElement>("Draft: Add insight").value).toBe(
      "A thought with <b>signs</b>.",
    );
    expect(screen.getByText("A question?")).toBeDefined();
    expect(screen.getByText("Luddy never posts for you.")).toBeDefined();
    expect(onStored).toHaveBeenCalledOnce();
  });

  it("name the text that they came from, also when it is changed below", async () => {
    await showDrafts();
    const heading = screen.getByRole("heading", { name: "Drafts for “A made-up post.”" });
    await user().click(changeText());
    await user().type(field(), " And more.");

    expect(heading.textContent).toBe("Drafts for “A made-up post.”");
  });

  it("take the focus to their heading if it was on Cancel, and are announced", async () => {
    await showDrafts();

    expect(document.activeElement?.textContent).toBe("Drafts for “A made-up post.”");
    expect(screen.getByText("Three drafts are ready.").getAttribute("role")).toBe("status");
  });

  it("leave the focus alone if the user has gone elsewhere", async () => {
    show();
    await start();
    act(() => changeText().focus());
    await answer({ type: "result", result });

    expect(document.activeElement).toBe(changeText());
    expect(screen.getByText("Three drafts are ready.")).toBeDefined();
  });

  it("offer Copy as the main action, and no Insert", async () => {
    await showDrafts();

    expect(button("Copy").className).toContain("bg-primary");
    expect(screen.queryByRole("button", { name: /insert/i })).toBeNull();
  });

  it("that are stored come back with their edits", () => {
    const [first, ...rest] = stored.draftSet?.drafts ?? [];
    if (!first || !stored.draftSet) throw new Error("no drafts");
    const drafts_ = [{ ...first, editedText: "My words." }, ...rest];
    show({ ...stored, draftSet: { ...stored.draftSet, drafts: drafts_ } });

    expect(screen.getByRole("heading", { name: "Drafts for “A stored post.”" })).toBeDefined();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Draft: Add insight").value).toBe(
      "My words.",
    );
    expect(document.activeElement).toBe(document.body);
  });

  it("that change in the store replace the ones on the screen, but not newer typing", async () => {
    const { rerender } = show(stored);
    await user().type(screen.getByLabelText("Draft: Add insight"), "!");
    rerender(<Tab workspace={{ ...stored }} />);
    expect(screen.getByDisplayValue("A thought with <b>signs</b>.!")).toBeDefined();
    const other = drafts.map((one) => ({ ...one, text: `New ${one.angle}.`, editedText: null }));
    rerender(
      <Tab workspace={{ ...stored, draftSet: { setId: "set-9", isUsed: false, drafts: other } }} />,
    );

    expect(screen.getByDisplayValue("New insight.")).toBeDefined();
  });

  it("that come back from the store after a job do not replace what was typed since", async () => {
    const { rerender } = show();
    await start();
    await answer({ type: "result", result });
    await user().type(screen.getByLabelText("Draft: Add insight"), " Typed.");
    const drafts_ = drafts.map((one) => ({ ...one, editedText: null }));
    rerender(
      <Tab
        workspace={{ ...stored, draftSet: { setId: "set-1", isUsed: false, drafts: drafts_ } }}
      />,
    );

    expect(screen.getByDisplayValue("A thought with <b>signs</b>. Typed.")).toBeDefined();
  });
});

describe("editing", () => {
  it("is saved once, 500 ms after the last key", async () => {
    await showDrafts();
    const draft = screen.getByLabelText<HTMLTextAreaElement>("Draft: Add insight");
    await user().clear(draft);
    await user().type(draft, "My own words.");
    await wait(400);
    expect(messages("workspace.save-edit")).toEqual([]);
    await wait(200);

    expect(messages("workspace.save-edit")).toEqual([
      {
        v: 1,
        type: "workspace.save-edit",
        tabId: TAB,
        setId: "set-1",
        draftId: "one",
        text: "My own words.",
      },
    ]);
  });

  it("two drafts in a row saves both", async () => {
    await showDrafts();
    await user().type(screen.getByLabelText("Draft: Add insight"), "!");
    await press("Ask a question");
    await user().type(screen.getByLabelText("Draft: Ask a question"), "!");
    await wait(600);

    expect(messages("workspace.save-edit")).toMatchObject([
      { draftId: "one" },
      { draftId: "two", text: "A question?!" },
    ]);
  });

  it("is saved at once when the panel closes", async () => {
    const { unmount } = show(stored);
    await user().type(screen.getByLabelText("Draft: Add insight"), "!");
    unmount();

    expect(messages("workspace.save-edit")).toHaveLength(1);
  });

  it.each([
    ["the page away", () => window.dispatchEvent(new Event("pagehide"))],
    ["the focus away", () => window.dispatchEvent(new Event("blur"))],
    ["the panel out of sight", () => document.dispatchEvent(new Event("visibilitychange"))],
  ])("is saved once when Chrome takes %s before the half second is over", async (_name, leave) => {
    const { unmount } = show(stored);
    await user().type(screen.getByLabelText("Draft: Add insight"), "!");
    act(() => void leave());
    expect(messages("workspace.save-edit")).toHaveLength(1);
    await wait(600);
    unmount();

    expect(messages("workspace.save-edit")).toHaveLength(1);
  });

  describe("that cannot be saved", () => {
    const NOT_SAVED = "This change was not saved. Copy the text to keep it.";
    const failOnce = () =>
      sendMessage.mockResolvedValueOnce({ v: 1, ok: false, error: { code: "E9", reason: "x" } });
    const type = async (name: string, text: string) => {
      await user().type(screen.getByLabelText(name), text);
      await wait(600);
    };

    it("is said at that draft, which can still be copied", async () => {
      await showDrafts();
      failOnce();
      await type("Draft: Add insight", "!");

      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe(NOT_SAVED);
      expect(screen.getByLabelText("Draft: Add insight").getAttribute("aria-describedby")).toBe(
        alert.id,
      );
      await press("Copy");
      expect(writeText).toHaveBeenCalledExactlyOnceWith("A thought with <b>signs</b>.!");
      await press("Ask a question");
      expect(screen.queryByText(NOT_SAVED)).toBeNull();
      await press("Add insight");
      expect(screen.getByText(NOT_SAVED)).toBeDefined();
    });

    it("is no longer said once a later change was saved", async () => {
      await showDrafts();
      failOnce();
      await type("Draft: Add insight", "!");
      expect(screen.getByText(NOT_SAVED)).toBeDefined();
      await type("Draft: Add insight", "!");

      expect(screen.queryByText(NOT_SAVED)).toBeNull();
    });
  });

  it("an empty draft cannot be copied or saved", async () => {
    await showDrafts();
    await user().clear(screen.getByLabelText("Draft: Add insight"));
    await wait(600);
    await press("Copy");

    expect(messages("workspace.save-edit")).toEqual([]);
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe("copying", () => {
  const COPIED = "Copied. Paste it into LinkedIn's comment box.";
  const FAILED = "Copying did not work. The text is selected: press Ctrl+C or Command+C.";

  /** The browser answers after the click, so the result is shown a moment later. */
  const pressCopy = async () => {
    await press("Copy");
    await wait(0);
  };

  it("copies the text on the screen, says so for 4 seconds and reports the use", async () => {
    await showDrafts();
    await user().type(screen.getByLabelText("Draft: Add insight"), " Mine.");
    stubClipboard();
    await pressCopy();

    expect(writeText).toHaveBeenCalledExactlyOnceWith("A thought with <b>signs</b>. Mine.");
    expect(screen.getByText(COPIED).closest("[role=status]")).not.toBeNull();
    expect(messages("draft.used")).toEqual([
      { v: 1, type: "draft.used", tabId: TAB, setId: "set-1", how: "copy" },
    ]);
    await wait(3_800);
    expect(screen.queryByText(COPIED)).not.toBeNull();
    await wait(300);
    expect(screen.queryByText(COPIED)).toBeNull();
  });

  it("that fails selects the text and says what to press", async () => {
    await showDrafts();
    stubClipboard();
    writeText.mockRejectedValue(new Error("made up"));
    await pressCopy();

    const draft = screen.getByLabelText<HTMLTextAreaElement>("Draft: Add insight");
    expect(screen.getByRole("alert").textContent).toBe(FAILED);
    expect(document.activeElement).toBe(draft);
    expect([draft.selectionStart, draft.selectionEnd]).toEqual([0, draft.value.length]);
    expect(messages("draft.used")).toEqual([]);
    expect(screen.queryByText(COPIED)).toBeNull();
  });
});

describe("errors", () => {
  const E4 = { code: "E4", reason: "time_limit", provider: "openai" } as const;

  it("keep the text, take the focus from Cancel, and name provider and next step", async () => {
    show();
    await start();
    await fail(E4);

    const title =
      "OpenAI took too long to answer. Nothing was changed. Trying again may cost money.";
    expect(within(screen.getByRole("alert")).getByText(title)).toBe(document.activeElement);
    expect(field().value).toBe("A made-up post.");
    expect(requests).toHaveLength(1);
  });

  it("Try again sends the text once more, and refers to the destination", async () => {
    show();
    await start();
    await fail(E4);
    expect(screen.queryByRole("button", { name: "Draft comments" })).toBeNull();
    expect(button("Try again").getAttribute("aria-describedby")?.split(" ")).toContain(
      screen.getByText("Sends to OpenAI, model-a.").id,
    );
    await press("Try again");

    expect(requests).toHaveLength(2);
    expect(document.activeElement).toBe(button("Cancel"));
  });

  it.each([
    [{ code: "E1", reason: "invalid_key", provider: "openai" }, "Check key", "providers"],
    [{ code: "E2", reason: "unknown_model", provider: "openai" }, "Choose a model", "providers"],
    [{ code: "E6", reason: "server_error", provider: "openai" }, "Switch provider", "providers"],
    [{ code: "policy", reason: "consent_missing" }, "Review and decide", "consent"],
  ] as const)("%o offers %s, and drafting stays possible", async (error, action, route) => {
    show();
    await start();
    await fail(error);
    await press(action);

    expect(onOpenApp).toHaveBeenCalledExactlyOnceWith(route);
    expect(button("Draft comments")).toBeDefined();
  });

  it("a text that is too long is edited, not sent again", async () => {
    show();
    await start();
    await fail({ code: "E14", reason: "text_too_long" });
    expect(
      screen.getByText("This text is too long for model-a. Make it shorter, then try again."),
    ).toBeDefined();
    await press("Edit text");

    expect(document.activeElement).toBe(field());
    expect(requests).toHaveLength(1);
  });

  it("missing access is asked for in the click, and nothing is sent by that", async () => {
    show();
    await start();
    await fail({ code: "E13", reason: "no_access", provider: "openai" });
    expect(screen.getByText("Chrome has not given Luddy access to api.openai.com.")).toBeDefined();
    await press("Allow access");

    expect(requestAccess).toHaveBeenCalledExactlyOnceWith({
      origins: ["https://api.openai.com/*"],
    });
    // Chrome answers after the click.
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(requests).toHaveLength(1);
    expect(document.activeElement).toBe(button("Draft comments"));
  });

  it("after Allow access the button to draft has the focus, also with older drafts", async () => {
    show(stored);
    await user().click(changeText());
    await press("Draft comments");
    await fail({ code: "E13", reason: "no_access", provider: "openai" });
    await press("Allow access");

    // Chrome answers after the click.
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(document.activeElement).toBe(button("Draft comments"));
  });

  it("access that is refused again leaves the message where it is", async () => {
    requestAccess.mockResolvedValue(false);
    show();
    await start();
    await fail({ code: "E13", reason: "no_access", provider: "openai" });
    await press("Allow access");

    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("a refusal without an action only says why", async () => {
    show();
    await start();
    await fail({ code: "policy", reason: "busy" });

    expect(within(screen.getByRole("alert")).queryByRole("button")).toBeNull();
    expect(button("Draft comments")).toBeDefined();
  });

  it("leave drafts that were there before on the screen", async () => {
    show(stored);
    await user().click(changeText());
    await press("Draft comments");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    await fail(E4);

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
  });
});
