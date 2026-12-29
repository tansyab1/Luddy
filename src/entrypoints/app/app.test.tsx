import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOTHING } from "../../../tests/setup/data-page";
import { App } from "./app";

const sendMessage = vi.fn<(message: { type: string }) => Promise<unknown>>();
const persist = vi.fn<() => Promise<boolean>>();
const answer = (data: object) => ({ v: 1, ok: true, data });
const nothingDone = { consent: "missing", mode: null, destination: null };
const allDone = { consent: "given", mode: "side-panel", destination: { model: "model-a" } };

const goTo = (hash: string) =>
  act(() => {
    window.location.hash = hash;
    // jsdom reports the change later; the browser does it by itself.
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
const renderAt = (hash: string) => {
  window.history.replaceState(null, "", `/app.html${hash}`);
  return render(<App />);
};
const h1 = () => screen.getByRole("heading", { level: 1 });

beforeEach(() => {
  sendMessage.mockReset().mockImplementation(({ type }) => {
    if (type === "data.list") return Promise.resolve(answer(NOTHING));
    const data = type === "voice.get" ? { status: "none", voice: null } : nothingDone;
    return Promise.resolve(answer(data));
  });
  persist.mockReset().mockResolvedValue(true);
  vi.spyOn(window, "scrollTo").mockReturnValue(undefined);
  const event = { addListener: vi.fn(), removeListener: vi.fn() };
  vi.stubGlobal("chrome", {
    permissions: { onAdded: event, onRemoved: event, contains: () => Promise.resolve(true) },
    runtime: {
      // The saved services have an answer of their own; the tests of that page look at them.
      sendMessage: (message: { type: string }) =>
        message.type === "settings.get"
          ? Promise.resolve(answer({ providers: [], tried: [] }))
          : sendMessage(message),
      onMessage: event,
    },
  });
  vi.stubGlobal("navigator", Object.assign(window.navigator, { storage: { persist } }));
});

const STEPS = [
  ["#/consent", "Before you start", "Step 1 of 4"],
  ["#/mode", "Where should Luddy appear?", "Step 2 of 4"],
  ["#/connect", "Connect an AI", "Step 3 of 4"],
] as const;
const SETTINGS = [
  ["#/providers", "AI providers"],
  ["#/search", "Evidence search"],
  ["#/voice", "Your voice"],
  ["#/appearance", "Where Luddy appears"],
  ["#/data", "Privacy and data"],
] as const;

describe("routes", () => {
  it.each(STEPS)("%s: %s, %s", (hash, title, step) => {
    renderAt(hash);

    expect(h1().textContent).toBe(title);
    expect(document.title).toBe(`${title} – Luddy setup`);
    expect(screen.getByText(step)).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  // Its heading depends on what is set up, so it comes with the answer of the worker.
  it("#/finish: the voice, Step 4 of 4", async () => {
    sendMessage.mockImplementation(({ type }) =>
      Promise.resolve(answer(type === "voice.get" ? { status: "none", voice: null } : allDone)),
    );
    renderAt("#/connect");
    goTo("#/finish");

    await waitFor(() => expect(h1().textContent).toBe("How should drafts sound?"));
    await waitFor(() => expect(document.activeElement).toBe(h1()));
    expect(document.title).toBe("How should drafts sound? – Luddy setup");
    expect(screen.getByText("Step 4 of 4")).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it.each(SETTINGS)("%s: %s", (hash, title) => {
    renderAt(hash);

    expect(h1().textContent).toBe(title);
    expect(document.title).toBe(`${title} – Luddy settings`);
    const nav = screen.getByRole("navigation", { name: "Settings" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual([title]);
    expect(within(nav).getAllByRole("link")).toHaveLength(5);
  });

  it("a route with a provider belongs to AI providers", () => {
    renderAt("#/providers/openai");

    expect(h1().textContent).toBe("AI providers");
  });

  it("moving to another page changes the title and gives focus to its heading", () => {
    renderAt("#/providers");
    expect(document.activeElement).toBe(document.body);
    goTo("#/voice");

    expect(h1().textContent).toBe("Your voice");
    expect(document.title).toBe("Your voice – Luddy settings");
    expect(document.activeElement).toBe(h1());
  });
});

describe("an unknown route", () => {
  it.each([
    ["nothing is done", nothingDone, "Before you start", "#/consent"],
    ["only the AI is missing", { ...allDone, destination: null }, "Connect an AI", "#/connect"],
    ["everything is done", allDone, "AI providers", "#/providers"],
  ])("goes on where the user left off: %s", async (_name, state, title, hash) => {
    sendMessage.mockResolvedValue(answer(state));
    const before = window.history.length;
    renderAt("#/nowhere");

    await waitFor(() => expect(h1().textContent).toBe(title));
    expect(window.location.hash).toBe(hash);
    // Back must not lead to the unknown route again.
    expect(window.history.length).toBe(before);
  });

  it("says that it is loading", () => {
    sendMessage.mockReturnValue(new Promise(() => {}));
    renderAt("");

    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(document.title).toBe("Luddy");
  });

  it("says when the settings cannot be read, and tries again only when asked", async () => {
    const error = { code: "E9", reason: "settings_unreadable" };
    sendMessage.mockResolvedValue({ v: 1, ok: false, error });
    renderAt("");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Luddy could not read its settings.",
    );
    expect(screen.getByRole("link", { name: "Open Privacy and data" }).getAttribute("href")).toBe(
      "#/data",
    );
    expect(sendMessage).toHaveBeenCalledOnce();
    sendMessage.mockResolvedValue(answer(nothingDone));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(h1().textContent).toBe("Before you start"));
  });
});

describe("the frame of every page", () => {
  it("the skip link is first and moves focus to the content without changing the route", async () => {
    renderAt("#/voice");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Skip to content");
    await userEvent.keyboard("{Enter}");

    expect(document.activeElement).toBe(screen.getByRole("main"));
    expect(window.location.hash).toBe("#/voice");
  });

  it.each([
    ["#/consent", "#/consent"],
    ["#/voice", "#/data"],
  ])("%s has the disclosure and the privacy policy in its footer", (hash, disclosure) => {
    renderAt(hash);
    const footer = within(screen.getByRole("contentinfo"));

    expect(
      footer.getByRole("link", { name: "What Luddy does with your data" }).getAttribute("href"),
    ).toBe(disclosure);
    const policy = footer.getByRole("link", { name: "Privacy policy (opens in new tab)" });
    expect(policy.getAttribute("href")).toBe("/privacy-draft.html");
    expect(policy.getAttribute("target")).toBe("_blank");
    expect(policy.getAttribute("rel")).toContain("noreferrer");
  });

  it("has one header, one main and the name Luddy", () => {
    renderAt("#/voice");

    expect(within(screen.getByRole("banner")).getByText("Luddy")).toBeDefined();
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("asks Chrome once to keep the data, and works if Chrome says no", async () => {
    persist.mockRejectedValue(new Error("made up"));
    renderAt("#/voice");
    goTo("#/data");
    await act(() => Promise.resolve());

    expect(persist).toHaveBeenCalledOnce();
    expect(h1().textContent).toBe("Privacy and data");
  });
});

describe("leaving a page with changes that are not saved (ST3)", () => {
  const VOICE = { status: "none", voice: null };
  const change = async () => {
    sendMessage.mockResolvedValue(answer(VOICE));
    renderAt("#/voice");
    await userEvent.type(await screen.findByLabelText("Expertise (optional)"), "Trade.");
  };
  const question = () => screen.queryByRole("alertdialog", { name: "Discard your changes?" });

  it("asks, and Cancel keeps the page, its text and its address", async () => {
    await change();
    goTo("#/data");
    expect(question()).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, hidden: true }).textContent).toBe("Your voice");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(question()).toBeNull();
    expect(window.location.hash).toBe("#/voice");
    expect(screen.getByLabelText<HTMLTextAreaElement>("Expertise (optional)").value).toBe("Trade.");
  });

  it("goes on when the user says so, with the focus on the new page", async () => {
    await change();
    goTo("#/appearance");
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(h1().textContent).toBe("Where Luddy appears");
    expect(question()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(h1()));
    goTo("#/voice");
    expect(question()).toBeNull();
  });

  it("does not ask if nothing has changed, and closing the tab asks only for changes", async () => {
    const isStopped = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    sendMessage.mockResolvedValue(answer(VOICE));
    renderAt("#/voice");
    const text = await screen.findByLabelText("Expertise (optional)");
    expect(isStopped()).toBe(false);
    await userEvent.type(text, "T");
    expect(isStopped()).toBe(true);
    await userEvent.clear(text);
    expect(isStopped()).toBe(false);
    goTo("#/data");
    expect(question()).toBeNull();
  });
});
