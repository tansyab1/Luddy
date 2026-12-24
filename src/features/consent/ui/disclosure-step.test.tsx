import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { noteErased } from "@/shared/lib/erased-notice";
import { DisclosureStep } from "./disclosure-step";

const sendMessage = vi.fn<(message: { type: string }) => Promise<unknown>>();
const ok = (data: object = {}) => Promise.resolve({ v: 1, ok: true, data });
const failed = () =>
  Promise.resolve({ v: 1, ok: false, error: { code: "E9", reason: "internal_error" } });
const fresh = { consent: "missing", mode: null, destination: null };

const AGREE = "I am 18 or older and I agree";
const button = (name: string) => screen.getByRole("button", { name });
const agreements = () =>
  sendMessage.mock.calls.map(([message]) => message).filter(({ type }) => type !== "state.get");

let state: object = fresh;
let answerAgree: () => Promise<unknown> = ok;

beforeEach(() => {
  state = fresh;
  answerAgree = () => {
    state = { ...state, consent: "given" };
    return ok();
  };
  sendMessage
    .mockReset()
    .mockImplementation(({ type }) => (type === "state.get" ? ok(state) : answerAgree()));
  vi.stubGlobal("chrome", {
    runtime: { sendMessage, onMessage: { addListener: vi.fn(), removeListener: vi.fn() } },
  });
  window.history.replaceState(null, "", "/app.html#/consent");
});

const show = async () => {
  render(<DisclosureStep />);
  await act(() => Promise.resolve());
};

describe("the disclosure", () => {
  it("shows all five points, each with its heading and text", async () => {
    await show();
    const points = within(screen.getByRole("list")).getAllByRole("listitem");

    expect(screen.getAllByRole("heading", { level: 2 }).map((one) => one.textContent)).toEqual([
      "What Luddy reads",
      "Where the text goes",
      "The risk to your LinkedIn account",
      "Other people's names",
      "You must be 18 or older",
    ]);
    expect(points).toHaveLength(5);
    expect(points[2]?.textContent).toContain("It could restrict your features or your account.");
    expect(points[3]?.textContent).toContain("Text you select or paste is sent as it is.");
  });

  it("offers two buttons of the same size, and says where to withdraw", async () => {
    await show();
    const heights = [AGREE, "Not now"].map((name) =>
      [...button(name).classList].filter((one) => /^(min-h|px|w|flex)-/.test(one)),
    );

    expect(heights[0]).toEqual(heights[1]);
    expect(screen.getByText(/withdraw at any time in Settings, Privacy and data/)).toBeDefined();
    expect(
      screen.getByRole("link", { name: "Privacy policy (opens in new tab)" }).getAttribute("href"),
    ).toBe("/privacy-draft.html");
  });
});

describe("agreeing", () => {
  it("sends the version that was shown, and goes to the next step", async () => {
    await show();
    await userEvent.click(button(AGREE));

    expect(agreements()).toEqual([
      { v: 1, type: "consent.agree", disclosureVersion: DISCLOSURE_VERSION },
    ]);
    await waitFor(() => expect(window.location.hash).toBe("#/mode"));
  });

  it("goes to the first step that is not finished", async () => {
    state = { ...fresh, consent: "outdated", mode: "side-panel" };
    await show();
    await userEvent.click(button(AGREE));

    await waitFor(() => expect(window.location.hash).toBe("#/connect"));
  });

  it("lets the start page tell if the settings cannot be read after it", async () => {
    await show();
    sendMessage.mockImplementation(({ type }) => (type === "state.get" ? failed() : ok()));
    await userEvent.click(button(AGREE));

    await waitFor(() => expect(window.location.hash).toBe("#/"));
  });

  it("shows that it is saving, and saves once", async () => {
    let finish: (answer: unknown) => void = () => {};
    answerAgree = () => new Promise((resolve) => (finish = resolve));
    await show();
    await userEvent.click(button(AGREE));

    expect(button(AGREE).getAttribute("aria-busy")).toBe("true");
    await userEvent.click(button(AGREE));
    await userEvent.click(button("Not now"));
    expect(agreements()).toHaveLength(1);
    expect(screen.queryByText(/Luddy is off/)).toBeNull();
    await act(async () => finish(await failed()));
  });

  it("says in words that it is saving, for as long as the disk takes", async () => {
    let finish: (answer: unknown) => void = () => {};
    answerAgree = () => new Promise((resolve) => (finish = resolve));
    await show();
    // Screen readers say nothing about a region that comes together with its text.
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("");

    vi.useFakeTimers({ shouldAdvanceTime: true });
    await userEvent.click(button(AGREE));
    expect(region.textContent).toBe("Saving");
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(region.textContent).toBe("Saving");
    expect(button(AGREE).getAttribute("aria-busy")).toBe("true");
    expect(window.location.hash).toBe("#/consent");
    expect(document.activeElement).toBe(button(AGREE));
    vi.useRealTimers();

    await act(async () => finish(await failed()));
    expect(region.textContent).toBe("");
    expect(screen.getByRole("alert").textContent).toContain("Luddy is still off");
  });

  it("says that Luddy is still off if it could not be saved, and can be tried again", async () => {
    answerAgree = failed;
    await show();
    await userEvent.click(button(AGREE));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your choice could not be saved, so Luddy is still off. Try again.",
    );
    expect(window.location.hash).toBe("#/consent");
    expect(document.activeElement).toBe(button(AGREE));

    answerAgree = ok;
    await userEvent.click(button(AGREE));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});

describe("not now", () => {
  it("stores nothing, says that Luddy is off, and can be taken back", async () => {
    await show();
    await userEvent.click(button("Not now"));

    expect(agreements()).toEqual([]);
    const words = screen.getByText(/^Luddy is off\. It has read nothing and will not\./);
    expect(screen.queryByRole("button", { name: AGREE })).toBeNull();
    // The pressed button is gone. Focus on the words reads them out.
    expect(document.activeElement).toBe(words);

    await userEvent.click(button("Review again"));
    expect(button(AGREE)).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });
});

describe("coming back", () => {
  it("after agreeing shows the points and goes on with the first step that is not finished", async () => {
    state = { ...fresh, consent: "given", mode: "side-panel" };
    await show();

    expect(screen.queryByRole("button", { name: AGREE })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    await userEvent.click(button("Continue"));
    await waitFor(() => expect(window.location.hash).toBe("#/connect"));
    expect(agreements()).toEqual([]);
  });

  it("asks again if the disclosure has changed since", async () => {
    state = { ...fresh, consent: "outdated" };
    await show();

    expect(button(AGREE)).toBeDefined();
  });
});

describe("after everything was deleted (ST5)", () => {
  const WORDS = "Everything was deleted. Luddy is back to its first-run state.";

  it("says so above the five points, once", async () => {
    noteErased();
    const { unmount } = render(<DisclosureStep />);
    expect((await screen.findByText(WORDS)).closest("[role=status]")).not.toBeNull();
    unmount();
    render(<DisclosureStep />);
    expect(screen.queryByText(WORDS)).toBeNull();
  });
});
