import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeStep } from "./mode-step";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const IN_PAGE = "In LinkedIn's page";
const SIDE_PANEL = "Side panel only";

/** Everything that the page asks of Chrome or the worker, in order. */
let asked: unknown[] = [];
const request = vi.fn<(wanted: object) => Promise<boolean>>();
const answerSet = vi.fn<() => Promise<unknown>>();
const ok = (data: object = {}) => ({ v: 1, ok: true, data });
const refused = (error: object) => ({ v: 1, ok: false, error });

const radio = (name: string) => screen.getByRole("radio", { name });
const next = () => screen.getByRole("button", { name: "Continue" });

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  asked = [];
  request.mockReset().mockResolvedValue(true);
  answerSet.mockReset().mockResolvedValue(ok());
  vi.stubGlobal("chrome", {
    permissions: {
      request: (wanted: object) => {
        asked.push(wanted);
        return request(wanted);
      },
    },
    runtime: {
      sendMessage: (message: { type: string }) => {
        if (message.type === "state.get") {
          return Promise.resolve(ok({ consent: "given", mode: "side-panel", destination: null }));
        }
        asked.push(message);
        return answerSet();
      },
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  window.history.replaceState(null, "", "/app.html#/mode");
});

describe("the choice", () => {
  it("has two options with what they mean, none selected, named by the question", () => {
    render(<ModeStep />);

    expect(
      screen.getByRole("radiogroup", { name: "Where should Luddy appear?" }).children,
    ).toHaveLength(2);
    for (const name of [IN_PAGE, SIDE_PANEL]) {
      expect(radio(name).getAttribute("aria-checked")).toBe("false");
    }
    const described = (name: string) =>
      document.getElementById(radio(name).getAttribute("aria-describedby") ?? "")?.textContent;
    expect(described(IN_PAGE)).toContain("Higher account risk");
    expect(described(SIDE_PANEL)).toContain("Lower account risk, but not none");
  });

  it("without one, Continue says what to do and stores nothing", async () => {
    render(<ModeStep />);
    await userEvent.click(next());

    expect(screen.getByRole("alert").textContent).toBe("Choose where Luddy should appear.");
    expect(document.activeElement).toBe(radio(IN_PAGE));
    expect(asked).toEqual([]);

    await userEvent.click(radio(SIDE_PANEL));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("in a build without in-page mode has one option, not selected, and says so", () => {
    parts.HAS_IN_PAGE = false;
    render(<ModeStep />);

    expect(screen.getAllByRole("radio")).toEqual([radio(SIDE_PANEL)]);
    expect(radio(SIDE_PANEL).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("This version of Luddy works in the side panel only.")).toBeDefined();
  });
});

describe("side panel only", () => {
  it("is stored without asking Chrome for anything", async () => {
    render(<ModeStep />);
    await userEvent.click(radio(SIDE_PANEL));
    await userEvent.click(next());

    expect(asked).toEqual([{ v: 1, type: "mode.set", mode: "side-panel" }]);
    await waitFor(() => expect(window.location.hash).toBe("#/connect"));
  });
});

describe("in LinkedIn's page", () => {
  const choose = async () => {
    render(<ModeStep />);
    await userEvent.click(radio(IN_PAGE));
  };

  it("asks for access in the click itself, before anything is waited for", async () => {
    await choose();
    // No await between the click and the check: a request after one would lose the user's click.
    act(() => next().click());
    expect(asked).toEqual([{ origins: ["https://www.linkedin.com/*"] }]);

    await waitFor(() => expect(window.location.hash).toBe("#/connect"));
    expect(asked.slice(1)).toEqual([{ v: 1, type: "mode.set", mode: "in-page" }]);
  });

  it("says that Chrome is asking, and asks once", async () => {
    request.mockReturnValue(new Promise(() => {}));
    await choose();
    await userEvent.click(next());

    expect(screen.getByRole("status").textContent).toBe("Waiting for Chrome's permission prompt");
    await userEvent.click(next());
    expect(asked).toHaveLength(1);
  });

  it.each([
    ["is denied", () => Promise.resolve(false)],
    ["cannot be asked for", () => Promise.reject(new Error("made up"))],
  ])("access that %s keeps the mode unset", async (_name, answer) => {
    request.mockImplementation(answer);
    await choose();
    await userEvent.click(next());

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Chrome did not give Luddy access to linkedin.com, so in-page mode is off.",
    );
    expect(asked).toHaveLength(1);
    expect(window.location.hash).toBe("#/mode");
    expect(document.activeElement).toBe(next());
  });
});

describe("saving", () => {
  const save = async () => {
    render(<ModeStep />);
    await userEvent.click(radio(SIDE_PANEL));
    await userEvent.click(next());
  };

  it.each([true, false])(
    "says so in words until it is done, in-page mode: %s",
    async (hasInPage) => {
      parts.HAS_IN_PAGE = hasInPage;
      let finish: (answer: unknown) => void = () => {};
      answerSet.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      render(<ModeStep />);
      const region = screen.getByRole("status");
      expect(region.textContent).toBe("");
      await userEvent.click(radio(SIDE_PANEL));
      await userEvent.click(next());

      // The same region as before: a screen reader announces only what changes in one that it knows.
      expect(screen.getByRole("status")).toBe(region);
      expect(region.textContent).toBe("Saving");
      await userEvent.click(next());
      expect(asked).toHaveLength(1);

      act(() => finish(refused({ code: "E9", reason: "internal_error" })));
      await screen.findByRole("alert");
      expect(region.textContent).toBe("");
    },
  );

  it("follows the question of Chrome, and one line says both", async () => {
    let allow: (isAllowed: boolean) => void = () => {};
    request.mockReturnValue(new Promise((resolve) => (allow = resolve)));
    answerSet.mockReturnValue(new Promise(() => {}));
    render(<ModeStep />);
    await userEvent.click(radio(IN_PAGE));
    await userEvent.click(next());
    const region = screen.getByRole("status");
    expect(region.textContent).toBe("Waiting for Chrome's permission prompt");

    act(() => allow(true));
    await waitFor(() => expect(region.textContent).toBe("Saving"));
  });

  it("that fails says so, and Continue tries again", async () => {
    answerSet.mockResolvedValueOnce(refused({ code: "E9", reason: "internal_error" }));
    await save();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Saving did not finish. Continue to try again.",
    );
    await userEvent.click(next());
    await waitFor(() => expect(window.location.hash).toBe("#/connect"));
  });

  it("without consent leads to the first step", async () => {
    answerSet.mockResolvedValue(refused({ code: "policy", reason: "consent_missing" }));
    await save();

    await waitFor(() => expect(window.location.hash).toBe("#/consent"));
  });
});
