import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FinishSetup } from "./finish-setup";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const ready = { consent: "given", mode: "side-panel", destination: { model: "model-a" } };
const RELOAD = "Reload LinkedIn tabs that are already open.";

let state: object;
let changed: (message: object) => void = () => undefined;
const query = vi.fn<(filter: object) => Promise<object[]>>();
const ok = (data: object) => ({ v: 1, ok: true, data });
const h1 = () => screen.findByRole("heading", { level: 1 });
const steps = () => screen.getAllByRole("listitem").map((step) => step.textContent);

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  state = ok(ready);
  query.mockReset().mockResolvedValue([]);
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage: () => Promise.resolve(state),
      onMessage: {
        addListener: (listener: typeof changed) => (changed = listener),
        removeListener: vi.fn(),
      },
    },
    tabs: { query },
  });
  window.history.replaceState(null, "", "/app.html#/finish");
});

describe("the finish view (OB4)", () => {
  it("side panel only: ready, with the three steps of that mode", async () => {
    render(<FinishSetup />);

    expect((await h1()).textContent).toBe("Luddy is ready.");
    expect(screen.getByText("Step 4 of 4")).toBeDefined();
    expect(steps()).toEqual([
      "1Select a post's text on LinkedIn.",
      "2Right-click and choose Use selection in Luddy.",
      "3Copy the draft you like.",
    ]);
    expect(query).not.toHaveBeenCalled();
  });

  it("in LinkedIn's page: other steps, and a hint only if LinkedIn is open", async () => {
    state = ok({ ...ready, mode: "in-page" });
    const { unmount } = render(<FinishSetup />);
    await h1();

    expect(steps()).toEqual([
      "1Open LinkedIn.",
      "2Find the Luddy control on a post.",
      "3Choose Draft comments.",
    ]);
    await waitFor(() =>
      expect(query).toHaveBeenCalledWith({ url: ["https://www.linkedin.com/*"] }),
    );
    expect(screen.queryByText(RELOAD)).toBeNull();
    unmount();

    query.mockResolvedValue([{ id: 1 }]);
    render(<FinishSetup />);
    expect(await screen.findByText(RELOAD)).toBeDefined();
  });

  it("without an AI: what is left, with the way there, and no steps", async () => {
    state = ok({ ...ready, destination: null });
    render(<FinishSetup />);

    expect((await h1()).textContent).toBe("One step left: connect an AI.");
    expect(screen.queryByRole("list")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Connect an AI" }));
    expect(window.location.hash).toBe("#/connect");
  });

  it("gives the focus to its heading, and does not take it back later", async () => {
    state = ok({ ...ready, destination: null });
    render(<FinishSetup />);
    await waitFor(async () => expect(document.activeElement).toBe(await h1()));
    expect(document.title).toBe("One step left: connect an AI – Luddy setup");
    act(() => screen.getByRole("button").focus());
    state = ok(ready);
    changed({ v: 1, type: "state.changed" });

    await waitFor(async () => expect((await h1()).textContent).toBe("Luddy is ready."));
    expect(document.title).toBe("Luddy is ready – Luddy setup");
    expect(document.activeElement).not.toBe(await h1());
  });

  it.each([
    ["consent", { ...ready, consent: "missing" }, "#/consent"],
    ["the mode", { ...ready, mode: null }, "#/mode"],
  ])("is not reached without %s", async (_name, now, hash) => {
    state = ok(now);
    render(<FinishSetup />);

    await waitFor(() => expect(window.location.hash).toBe(hash));
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("says when the settings cannot be read, and can try again", async () => {
    state = { v: 1, ok: false, error: { code: "E9", reason: "settings_unreadable" } };
    render(<FinishSetup />);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Luddy could not read its settings.",
    );
    state = ok(ready);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await h1()).textContent).toBe("Luddy is ready.");
  });
});
