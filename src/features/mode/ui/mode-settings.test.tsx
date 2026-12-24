import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeSettings } from "./mode-settings";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const IN_PAGE = "In LinkedIn's page";
const SIDE_PANEL = "Side panel only";

/** Everything that the page asks of Chrome or the worker, in order. */
let asked: unknown[] = [];
let mode: "in-page" | "side-panel" | null;
let hasAccess: boolean;
let onStateChanged: (message: object) => void;
const accessListeners = new Set<() => void>();
const request = vi.fn<() => Promise<boolean>>();
const answerSet = vi.fn<(mode: "in-page" | "side-panel") => Promise<unknown>>();
const ok = (data: object = {}) => ({ v: 1, ok: true, data });

const radio = (name: string) => screen.getByRole("radio", { name });
const button = (name: string) => screen.getByRole("button", { name });
const chosen = () =>
  screen.getAllByRole("radio").map((one) => one.getAttribute("aria-checked") === "true");
const setAccess = (has: boolean) => {
  hasAccess = has;
  for (const listener of accessListeners) listener();
};
const changeAccess = (has: boolean) =>
  act(async () => {
    setAccess(has);
    await Promise.resolve();
  });

const accessEvent = {
  addListener: (listener: () => void) => accessListeners.add(listener),
  removeListener: (listener: () => void) => accessListeners.delete(listener),
};

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  asked = [];
  mode = "in-page";
  hasAccess = true;
  accessListeners.clear();
  request.mockReset().mockImplementation(() => {
    setAccess(true);
    return Promise.resolve(true);
  });
  answerSet.mockReset().mockImplementation((next) => {
    mode = next;
    if (next === "side-panel") setAccess(false);
    onStateChanged({ v: 1, type: "state.changed" });
    return Promise.resolve(ok());
  });
  vi.stubGlobal("chrome", {
    permissions: {
      contains: () => Promise.resolve(hasAccess),
      request: (wanted: object) => {
        asked.push(wanted);
        return request();
      },
      onAdded: accessEvent,
      onRemoved: accessEvent,
    },
    runtime: {
      sendMessage: (message: { type: string; mode: "in-page" | "side-panel" }) => {
        if (message.type === "state.get") {
          return Promise.resolve(ok({ consent: "given", mode, destination: null }));
        }
        asked.push(message);
        return answerSet(message.mode);
      },
      onMessage: {
        addListener: (listener: typeof onStateChanged) => (onStateChanged = listener),
        removeListener: vi.fn(),
      },
    },
  });
});

async function open() {
  render(<ModeSettings />);
  await screen.findByRole("radiogroup");
}

describe("what is in use now", () => {
  it.each([
    ["in-page", true, [true, false], "Access to linkedin.com: yes"],
    ["side-panel", false, [false, true], "Access to linkedin.com: none"],
    [null, false, [false, false], "Access to linkedin.com: none"],
  ] as const)("%s", async (now, access, checked, words) => {
    [mode, hasAccess] = [now, access];
    await open();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Where Luddy appears");
    expect(chosen()).toEqual(checked);
    expect(await screen.findByText(words)).toBeDefined();
  });

  it("without a choice, Save choice says what to do", async () => {
    [mode, hasAccess] = [null, false];
    await open();
    await userEvent.click(button("Save choice"));

    expect(screen.getByRole("alert").textContent).toBe("Choose where Luddy should appear.");
    expect(asked).toEqual([]);
  });

  it("a build without in-page mode says nothing about LinkedIn's page or access", async () => {
    parts.HAS_IN_PAGE = false;
    mode = "side-panel";
    await open();

    expect(screen.getAllByRole("radio")).toEqual([radio(SIDE_PANEL)]);
    expect(document.body.textContent).not.toMatch(/Access to|In LinkedIn's page/);
  });
});

describe("changing to side panel only", () => {
  it("says that the access goes, then that it is saved, and shows the result", async () => {
    let finish: () => void = () => undefined;
    const answer = answerSet.getMockImplementation();
    answerSet.mockImplementation(async (next) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return answer?.(next);
    });
    await open();
    await userEvent.click(radio(SIDE_PANEL));
    await userEvent.click(button("Save choice"));

    expect(screen.getByRole("status").textContent).toBe("Removing access");
    act(() => finish());

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Saved."));
    expect(asked).toEqual([{ v: 1, type: "mode.set", mode: "side-panel" }]);
    expect(screen.getByText("Access to linkedin.com: none")).toBeDefined();
    expect(chosen()).toEqual([false, true]);
    expect(document.activeElement).toBe(button("Save choice"));
  });

  it("says so if Chrome keeps the access", async () => {
    answerSet.mockResolvedValue({ v: 1, ok: false, error: { code: "E9", reason: "access_kept" } });
    await open();
    await userEvent.click(radio(SIDE_PANEL));
    await userEvent.click(button("Save choice"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Chrome still lists access to linkedin.com. Remove it in Chrome's extension settings.",
    );
  });

  it("says so if it cannot be saved", async () => {
    answerSet.mockResolvedValue({ v: 1, ok: false, error: { code: "E9", reason: "internal" } });
    await open();
    await userEvent.click(radio(SIDE_PANEL));
    await userEvent.click(button("Save choice"));

    expect((await screen.findByRole("alert")).textContent).toContain("Saving did not finish.");
  });
});

describe("changing to in-page", () => {
  beforeEach(() => {
    [mode, hasAccess] = ["side-panel", false];
  });

  it("asks Chrome in the click itself, then saves", async () => {
    await open();
    await userEvent.click(radio(IN_PAGE));
    act(() => button("Save choice").click());
    expect(asked).toEqual([{ origins: ["https://www.linkedin.com/*"] }]);

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Saved."));
    expect(asked.slice(1)).toEqual([{ v: 1, type: "mode.set", mode: "in-page" }]);
    expect(screen.getByText("Access to linkedin.com: yes")).toBeDefined();
  });

  it("a refusal keeps the mode", async () => {
    request.mockResolvedValue(false);
    await open();
    await userEvent.click(radio(IN_PAGE));
    await userEvent.click(button("Save choice"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Chrome did not give Luddy access",
    );
    expect(asked).toHaveLength(1);
  });
});

describe("access that was taken back in Chrome", () => {
  const PAUSED = "In-page mode is paused because Chrome no longer gives access.";

  it("shows that in-page mode is paused as soon as it happens", async () => {
    await open();
    await waitFor(() => expect(screen.getByText("Access to linkedin.com: yes")).toBeDefined());
    expect(screen.queryByText(PAUSED)).toBeNull();

    await changeAccess(false);

    expect(screen.getByText(PAUSED)).toBeDefined();
    expect(screen.getByText("Access to linkedin.com: none")).toBeDefined();
  });

  it("Allow access asks Chrome, and then nothing is paused", async () => {
    hasAccess = false;
    await open();
    await userEvent.click(await screen.findByRole("button", { name: "Allow access" }));

    await waitFor(() => expect(screen.queryByText(PAUSED)).toBeNull());
    expect(asked[0]).toEqual({ origins: ["https://www.linkedin.com/*"] });
    expect(document.activeElement).toBe(radio(IN_PAGE));
  });

  it("Use side panel only changes the mode", async () => {
    hasAccess = false;
    await open();
    await userEvent.click(await screen.findByRole("button", { name: "Use side panel only" }));

    await waitFor(() => expect(chosen()).toEqual([false, true]));
    expect(asked).toEqual([{ v: 1, type: "mode.set", mode: "side-panel" }]);
    expect(document.activeElement).toBe(radio(SIDE_PANEL));
  });
});
