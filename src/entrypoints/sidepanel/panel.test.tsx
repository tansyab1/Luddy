import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../tests/setup/fake-port";
import { Panel } from "./panel";

type Listener = (message: unknown) => void;
type Message = { type: string; tabId?: number };

const destination = {
  destinationId: "shown",
  providerLabel: "OpenAI",
  model: "model-a",
  draftText: "Sends to OpenAI, model-a.",
  researchText: "Sends to OpenAI, model-a.",
  icon: "cloud",
};
const allDone = {
  consent: "given",
  mode: "side-panel",
  destination,
  page: "unknown",
  textBudget: { maxChars: 12_000, maxBytes: null },
  sampleBytes: [],
  search: { source: "native", service: "openai", label: "OpenAI", needsNotice: false },
};
const noConsent = { ...allDone, consent: "missing" };
const noMode = { ...allDone, mode: null };
const noProvider = { ...allDone, destination: null };
const ok = (data: object) => ({ v: 1, ok: true, data });
const failed = (reason: string) => ({ v: 1, ok: false, error: { code: "E9", reason } });
const incomingWith = (text: string, tab = "draft", incomingId = "incoming-1") => ({
  workspace: null,
  incoming: {
    incomingId,
    tab,
    source: {
      origin: "selection",
      text,
      target: null,
      comments: [],
      isShortened: false,
      hasMedia: false,
    },
  },
});
const workspaceWith = (text: string) => ({
  incoming: null,
  workspace: {
    task: "comment",
    source: {
      origin: "selection",
      text,
      target: null,
      comments: [],
      isShortened: false,
      hasMedia: false,
    },
    draftSet: null,
    research: null,
  },
});

let state: object = ok(allDone);
let workspaces: Record<number, object> = {};
let activeTab: { id: number } | undefined = { id: 1 };
const sendMessage = vi.fn<(message: Message) => Promise<unknown>>();
const createTab = vi.fn(() => Promise.resolve({}));
const query = vi.fn(() => Promise.resolve(activeTab ? [activeTab] : []));
const signals = new Set<Listener>();
const activations = new Set<() => void>();
type Update = (tabId: number, change: { url?: string; status?: string }) => void;
const updates = new Set<Update>();
const update = (...[tabId, news]: Parameters<Update>) =>
  act(async () => {
    for (const listener of updates) listener(tabId, news);
    await Promise.resolve();
  });
const questions = () => sendMessage.mock.calls.filter(([{ type }]) => type === "state.get").length;

const eventOf = <L,>(listeners: Set<L>) => ({
  addListener: (listener: L) => void listeners.add(listener),
  removeListener: (listener: L) => void listeners.delete(listener),
});
const show = async () => {
  const view = render(<Panel />);
  await act(() => Promise.resolve());
  return view;
};
const change = (next: object) =>
  act(async () => {
    state = next;
    for (const listener of signals) listener({ v: 1, type: "state.changed" });
    await Promise.resolve();
  });
const activate = (id: number) =>
  act(async () => {
    activeTab = { id };
    for (const listener of activations) listener();
    await Promise.resolve();
  });
const h2 = () => screen.getByRole("heading", { level: 2 }).textContent;
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  state = ok(allDone);
  workspaces = {};
  activeTab = { id: 1 };
  signals.clear();
  activations.clear();
  updates.clear();
  createTab.mockClear();
  query.mockClear();
  sendMessage
    .mockReset()
    .mockImplementation(({ type, tabId = 0 }) =>
      Promise.resolve(
        type === "state.get"
          ? state
          : (workspaces[tabId] ?? ok({ workspace: null, incoming: null })),
      ),
    );
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage,
      onMessage: eventOf(signals),
      getURL: (path: string) => `chrome-extension://luddy${path}`,
    },
    tabs: {
      query,
      create: createTab,
      onActivated: eventOf(activations),
      onUpdated: eventOf(updates),
    },
  });
});

describe("setup that is not finished", () => {
  it.each([
    ["no consent", noConsent, "Luddy is off.", "Review and decide", "#/consent"],
    [
      "an old consent",
      { ...allDone, consent: "outdated" },
      "Luddy is off.",
      "Review and decide",
      "#/consent",
    ],
    ["no mode", noMode, "Choose where Luddy appears.", "Choose where it appears", "#/mode"],
    ["no provider", noProvider, "Connect an AI to start.", "Connect an AI", "#/connect"],
  ])("%s: title and one action", async (_name, now, title, action, hash) => {
    state = ok(now);
    await show();

    expect(h2()).toBe(title);
    expect(within(screen.getByRole("main")).getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("tablist")).toBeNull();
    await press(action);
    expect(createTab).toHaveBeenCalledExactlyOnceWith({
      url: `chrome-extension://luddy/app.html${hash}`,
    });
  });

  it("asks for no workspace before the user agreed", async () => {
    state = ok(noConsent);
    await show();

    expect(sendMessage.mock.calls.map(([{ type }]) => type)).toEqual(["state.get"]);
  });

  it("that is finished elsewhere shows the tabs without a reload, and says so", async () => {
    state = ok(noProvider);
    await show();
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    await change(ok(noMode));
    expect(status.textContent).toBe("Choose where Luddy appears.");
    await change(ok(allDone));

    await waitFor(() => expect(screen.getAllByRole("tab")).toHaveLength(2));
    expect(status.textContent).toBe("Luddy is ready.");
  });

  it("consent that is withdrawn elsewhere takes the tabs away", async () => {
    await show();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    await change(ok(noConsent));

    expect(h2()).toBe("Luddy is off.");
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("loading and errors", () => {
  it("shows the header at once, and says that it is loading", () => {
    sendMessage.mockReturnValue(new Promise(() => {}));
    render(<Panel />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Luddy");
    expect(screen.getByText("Loading")).toBeDefined();
  });

  it("settings that cannot be read are an error with two ways on", async () => {
    state = failed("settings_unreadable");
    await show();

    expect(within(screen.getByRole("alert")).getByRole("heading", { level: 2 }).textContent).toBe(
      "Luddy could not read its settings.",
    );
    await press("Open Privacy and data");
    expect(createTab).toHaveBeenCalledExactlyOnceWith({
      url: "chrome-extension://luddy/app.html#/data",
    });
    state = ok(allDone);
    await press("Try again");
    await waitFor(() => expect(screen.getAllByRole("tab")).toHaveLength(2));
  });

  it("a workspace that cannot be read is an error too, not an empty form", async () => {
    workspaces = { 1: failed("workspace_unreadable") };
    await show();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Luddy could not read the work of this tab.",
    );
    workspaces = {};
    await press("Try again");
    await waitFor(() => expect(h2()).toBe("Draft a comment or reply"));
  });

  it.each([
    ["Chrome names no tab", () => Promise.resolve([])],
    ["Chrome does not answer", () => Promise.reject(new Error("made up"))],
  ])("if %s, it can be tried again", async (_name, answer) => {
    query.mockImplementationOnce(answer);
    await show();
    expect(screen.getByRole("alert")).toBeDefined();
    await press("Try again");

    await waitFor(() => expect(screen.getAllByRole("tab")).toHaveLength(2));
  });
});

describe("a later error", () => {
  const closed = vi.fn();
  const typeAndStart = async () => {
    const { worker, screen: port } = createFakePort();
    closed.mockClear();
    worker.onDisconnect.addListener(closed);
    vi.stubGlobal("chrome", { ...chrome, runtime: { ...chrome.runtime, connect: () => port } });
    await show();
    await userEvent.type(await screen.findByLabelText("Post text"), "Typed text");
    await press("Draft comments");
    expect(screen.getByText(/^Writing three drafts/)).toBeDefined();
  };

  it.each([
    [
      "the work of the tab",
      () => {
        workspaces = { 1: failed("workspace_unreadable") };
        return change(state);
      },
      "Luddy could not read the work of this tab.",
    ],
    [
      "the settings",
      () => change(failed("settings_unreadable")),
      "Luddy could not read its settings.",
    ],
  ])("about %s stands above the work, which goes on", async (_name, breakIt, title) => {
    await typeAndStart();
    await breakIt();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(title);
    const work = screen.getByRole("tablist");
    expect(alert.compareDocumentPosition(work)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText(/^Writing three drafts/)).toBeDefined();
    expect(closed).not.toHaveBeenCalled();
    workspaces = {};
    state = ok(allDone);
    await press("Try again");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByText(/^Writing three drafts/)).toBeDefined();
  });

  it.each(["worker_unavailable", "settings_and_consent_unreadable"])(
    "that leaves open whether the user still agrees hides the work but does not lose it (%s)",
    async (reason) => {
      await show();
      await userEvent.type(await screen.findByLabelText("Post text"), "Typed text");
      await change(failed(reason));

      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByDisplayValue("Typed text")).toBeNull();
      await change(ok(allDone));
      expect(await screen.findByDisplayValue("Typed text")).toBeDefined();
    },
  );

  it("after consent was withdrawn brings no work back", async () => {
    await show();
    await change(ok(noConsent));
    await change(failed("settings_unreadable"));

    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("consent that is withdrawn while an error is shown takes the work away", async () => {
    await show();
    await change(failed("settings_unreadable"));
    await change(ok(noConsent));

    expect(h2()).toBe("Luddy is off.");
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("the tabs", () => {
  it("are Draft and Research, inside main, with the draft first", async () => {
    await show();
    const main = within(screen.getByRole("main"));

    expect(main.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Draft", "Research"]);
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(h2()).toBe("Draft a comment or reply");
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));
    expect(h2()).toBe("Research");
  });

  it("share the text, in both directions (WCAG 3.3.7)", async () => {
    await show();
    await userEvent.type(await screen.findByLabelText("Post text"), "Typed for a draft");
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));
    const field = screen.getByLabelText<HTMLTextAreaElement>("Post text");
    expect(field.value).toBe("Typed for a draft");
    await userEvent.type(field, " and more");
    await userEvent.click(screen.getByRole("tab", { name: "Draft" }));

    expect(screen.getByDisplayValue("Typed for a draft and more")).toBeDefined();
  });

  it("a run of research goes on while the user looks at the drafts", async () => {
    const { worker, screen: port } = createFakePort();
    const closed = vi.fn();
    worker.onDisconnect.addListener(closed);
    vi.stubGlobal("chrome", { ...chrome, runtime: { ...chrome.runtime, connect: () => port } });
    await show();
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));
    await userEvent.type(await screen.findByLabelText("Post text"), "A post");
    await press("Research this text");
    await userEvent.click(screen.getByRole("tab", { name: "Draft" }));
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    expect(closed).not.toHaveBeenCalled();
  });

  it("can be skipped with the first link", async () => {
    await show();
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Skip to content");
    await userEvent.keyboard("{Enter}");

    expect(document.activeElement).toBe(screen.getByRole("tabpanel"));
  });

  it("Settings opens the app page where the user left off", async () => {
    await show();
    await press("Settings");

    expect(createTab).toHaveBeenCalledExactlyOnceWith({
      url: "chrome-extension://luddy/app.html",
    });
  });
});

describe("the browser tab", () => {
  it("that becomes active brings its own work, and the first one comes back", async () => {
    workspaces = { 1: ok(workspaceWith("Post of A")), 2: ok(workspaceWith("Post of B")) };
    await show();
    expect(await screen.findByText("Post of A")).toBeDefined();
    expect(query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    await activate(2);

    expect(await screen.findByText("Post of B")).toBeDefined();
    expect(screen.queryByText("Post of A")).toBeNull();
    await activate(1);
    expect(await screen.findByText("Post of A")).toBeDefined();
  });

  it("never shows the work of another tab while its own is on the way", async () => {
    workspaces = { 1: ok(workspaceWith("Post of A")) };
    await show();
    await screen.findByText("Post of A");
    sendMessage.mockImplementation(({ type }) =>
      type === "state.get" ? Promise.resolve(state) : new Promise(() => {}),
    );
    await activate(2);

    expect(screen.queryByText("Post of A")).toBeNull();
  });

  it("the chosen view stays when the browser tab changes", async () => {
    await show();
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));
    await activate(2);

    await waitFor(() => expect(h2()).toBe("Research"));
  });

  it("keeps typed text and a running job while the user looks elsewhere", async () => {
    const { worker, screen: port } = createFakePort();
    const requests: { requestId: string }[] = [];
    const closed = vi.fn();
    worker.onMessage.addListener((request: { requestId: string }) => void requests.push(request));
    worker.onDisconnect.addListener(closed);
    vi.stubGlobal("chrome", { ...chrome, runtime: { ...chrome.runtime, connect: () => port } });
    await show();
    await userEvent.type(await screen.findByLabelText("Post text"), "Typed for A");
    await activate(2);
    expect((await screen.findByLabelText<HTMLTextAreaElement>("Post text")).value).toBe("");
    await activate(1);
    expect(await screen.findByDisplayValue("Typed for A")).toBeDefined();

    await press("Draft comments");
    await activate(2);
    await userEvent.click(screen.getByRole("tab", { name: "Research" }));
    expect(screen.queryByText(/^Writing three drafts/)).toBeNull();
    const drafts = ["insight", "question", "counterpoint"].map((angle) => ({
      draftId: angle,
      angle,
      text: `A made-up ${angle}.`,
    }));
    act(() =>
      worker.postMessage({
        v: 1,
        requestId: requests[0]?.requestId,
        type: "result",
        result: { kind: "draft", setId: "set-1", drafts },
      }),
    );
    await activate(1);
    await userEvent.click(screen.getByRole("tab", { name: "Draft" }));

    expect(await screen.findByRole("heading", { name: "Drafts for “Typed for A”" })).toBeDefined();
    expect(requests).toHaveLength(1);
  });

  it("is read again when the user comes back to it", async () => {
    workspaces = { 1: ok({ workspace: null, incoming: null }) };
    await show();
    await activate(2);
    workspaces = { 1: ok(workspaceWith("Made in the page meanwhile")) };
    await activate(1);

    expect(await screen.findByDisplayValue("Made in the page meanwhile")).toBeDefined();
  });

  it("keeps what was typed when it is read again", async () => {
    await show();
    await userEvent.type(screen.getByLabelText("Post text"), "Mine");
    await activate(2);
    await activate(1);

    expect(screen.getByLabelText<HTMLTextAreaElement>("Post text").value).toBe("Mine");
  });

  it("stops listening when the panel closes", async () => {
    const { unmount } = await show();
    unmount();

    expect(activations.size + signals.size + updates.size).toBe(0);
  });
});

describe("the page beside the panel", () => {
  it("is looked at again when its address changes, also without a page load (AC-024b)", async () => {
    await show();
    state = ok({ ...allDone, mode: "in-page", page: "messaging" });
    await update(1, { url: "https://www.linkedin.com/messaging/" });
    expect(screen.getByText("Luddy is off on LinkedIn pages with private messages.")).toBeDefined();
    // On a site without access Chrome says only that something was loaded.
    state = ok(allDone);
    await update(1, { status: "complete" });
    expect(screen.queryByText("Luddy is off on LinkedIn pages with private messages.")).toBeNull();
  });

  it("other tabs, and pages that Luddy knows nothing about, cause no question", async () => {
    await show();
    const before = questions();
    await update(2, { url: "https://www.linkedin.com/feed/" });
    await update(1, { status: "complete" });
    await update(1, { status: "loading" });
    expect(questions()).toBe(before);
  });

  it("that is not recognised still leaves the form usable (AC-024a)", async () => {
    state = ok({ ...allDone, mode: "in-page", page: "unrecognised" });
    await show();
    expect(screen.getByText(/^Luddy does not recognise this page\./)).toBeDefined();
    await userEvent.type(await screen.findByLabelText("Post text"), "Typed text");
    const { disabled, ariaDisabled } = screen.getByRole<HTMLButtonElement>("button", {
      name: "Draft comments",
    });
    expect([disabled, ariaDisabled]).toEqual([false, null]);
  });
});

describe("text that comes from the page", () => {
  const selectedTab = () => screen.getByRole("tab", { selected: true }).textContent;

  it("is there when the panel opens", async () => {
    workspaces = { 1: ok(incomingWith("A selected post")) };
    await show();

    expect(selectedTab()).toBe("Draft");
    expect(screen.getByLabelText<HTMLTextAreaElement>("Post text").value).toBe("A selected post");
  });

  it("fills an open panel, in the view that it was sent to", async () => {
    await show();
    workspaces = { 1: ok(incomingWith("For research", "research")) };
    await change(state);
    expect(selectedTab()).toBe("Research");
    expect(screen.getByDisplayValue("For research")).toBeDefined();

    // The user may go elsewhere; the same text does not bring them back.
    await userEvent.click(screen.getByRole("tab", { name: "Draft" }));
    await change(state);
    expect(selectedTab()).toBe("Draft");

    workspaces = { 1: ok(incomingWith("Again", "research", "incoming-2")) };
    await change(state);
    expect(selectedTab()).toBe("Research");
  });

  it("for another browser tab changes nothing here", async () => {
    await show();
    await activate(2);
    workspaces = { 1: ok(incomingWith("For tab 1", "research")) };
    await change(state);
    expect(selectedTab()).toBe("Draft");
    expect(screen.queryByText("For tab 1")).toBeNull();
    await activate(1);
    expect(selectedTab()).toBe("Research");
  });
});

it("beside private messages the panel sends nothing", async () => {
  state = ok({ ...allDone, mode: "in-page", page: "messaging" });
  await show();

  expect(screen.getByText("Luddy is off on LinkedIn pages with private messages.")).toBeDefined();
  expect(screen.getByRole("button", { name: "Draft comments" }).getAttribute("aria-disabled")).toBe(
    "true",
  );
});
