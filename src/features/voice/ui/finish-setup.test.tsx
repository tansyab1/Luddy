import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FinishSetup } from "./finish-setup";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const ready = { consent: "given", mode: "side-panel", destination: { model: "model-a" } };
const RELOAD = "Reload LinkedIn tabs that are already open.";

let state: object;
/** The answer to `voice.get`, and to `voice.save`. */
let voice: object;
let saving: object;
const sent: Readonly<Record<string, unknown>>[] = [];
const listeners = new Set<(message: object) => void>();
const changed = (message: object) => {
  for (const listener of listeners) listener(message);
};
const query = vi.fn<(filter: object) => Promise<object[]>>();
const ok = (data: object) => ({ v: 1, ok: true, data });
const h1 = () => screen.findByRole("heading", { level: 1 });
const press = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const LATER = "You can add your voice later in Settings.";
/** The form comes first. */
const showFinished = async () => {
  const view = render(<FinishSetup />);
  await press("Skip");
  return view;
};
const steps = () => screen.getAllByRole("listitem").map((step) => step.textContent);

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  state = ok(ready);
  voice = ok({ status: "none", voice: null });
  saving = ok({});
  sent.length = 0;
  listeners.clear();
  query.mockReset().mockResolvedValue([]);
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage: (message: Readonly<{ type: string }>) => {
        sent.push(message);
        if (message.type === "voice.get") return Promise.resolve(voice);
        return Promise.resolve(message.type === "voice.save" ? saving : state);
      },
      onMessage: {
        addListener: (listener: typeof changed) => listeners.add(listener),
        removeListener: (listener: typeof changed) => listeners.delete(listener),
      },
    },
    tabs: { query },
  });
  window.history.replaceState(null, "", "/app.html#/finish");
});

describe("the voice in the setup (OB4)", () => {
  const field = async (name: string) => screen.findByLabelText<HTMLTextAreaElement>(name);
  const saved = () => sent.filter(({ type }) => type === "voice.save");

  it("is offered as step 4, with everything optional", async () => {
    render(<FinishSetup />);
    expect((await h1()).textContent).toBe("How should drafts sound?");
    expect(screen.getByText("Step 4 of 4")).toBeDefined();
    expect(screen.getByText("Everything here is optional.")).toBeDefined();
    expect(await field("Expertise (optional)")).toBeDefined();
    expect(screen.queryByText("Luddy is ready.")).toBeNull();
  });

  it("Skip saves nothing, says where it is later, and gives the heading the focus", async () => {
    render(<FinishSetup />);
    await userEvent.type(await field("Expertise (optional)"), "Trade.");
    await press("Skip");
    expect((await h1()).textContent).toBe("Luddy is ready.");
    expect(document.activeElement).toBe(await h1());
    expect(screen.getByText(LATER)).toBeDefined();
    expect(saved()).toEqual([]);
  });

  it("Save and finish stores the voice, and then shows how to start", async () => {
    render(<FinishSetup />);
    await userEvent.type(await field("Expertise (optional)"), "Trade.");
    await press("Save and finish");
    expect((await h1()).textContent).toBe("Luddy is ready.");
    expect(document.activeElement).toBe(await h1());
    expect(saved()).toMatchObject([{ voice: { expertise: "Trade.", tone: null, samples: [] } }]);
    expect(screen.queryByText(LATER)).toBeNull();
  });

  it("works with nothing filled in", async () => {
    render(<FinishSetup />);
    await press("Save and finish");
    expect((await h1()).textContent).toBe("Luddy is ready.");
  });

  it("a failure keeps the text on the page", async () => {
    saving = { v: 1, ok: false, error: { code: "E9", reason: "internal_error" } };
    render(<FinishSetup />);
    await userEvent.type(await field("Expertise (optional)"), "Trade.");
    await press("Save and finish");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your voice could not be saved. Your text is still here. Try again.",
    );
    expect((await field("Expertise (optional)")).value).toBe("Trade.");
    expect((await h1()).textContent).toBe("How should drafts sound?");
  });

  it("settings that cannot be read for a moment do not cost the user the text", async () => {
    render(<FinishSetup />);
    await userEvent.type(await field("Expertise (optional)"), "Trade.");
    state = { v: 1, ok: false, error: { code: "E9", reason: "settings_unreadable" } };
    const asked = sent.length;
    changed({ v: 1, type: "state.changed" });
    await waitFor(() => expect(sent.length).toBeGreaterThan(asked));
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    expect((await field("Expertise (optional)")).value).toBe("Trade.");
  });

  it("a voice that cannot be read does not stop the setup", async () => {
    voice = { v: 1, ok: false, error: { code: "E9", reason: "internal_error" } };
    render(<FinishSetup />);
    expect(await screen.findByRole("alert")).toBeDefined();
    await press("Skip");
    expect((await h1()).textContent).toBe("Luddy is ready.");
  });
});

describe("the finish view (OB4)", () => {
  it("side panel only: ready, with the three steps of that mode", async () => {
    await showFinished();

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
    const { unmount } = await showFinished();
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
    await showFinished();
    expect(await screen.findByText(RELOAD)).toBeDefined();
  });

  it("without an AI: what is left, with the way there, and no steps", async () => {
    state = ok({ ...ready, destination: null });
    await showFinished();

    expect((await h1()).textContent).toBe("One step left: connect an AI.");
    expect(screen.queryByRole("list")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Connect an AI" }));
    expect(window.location.hash).toBe("#/connect");
  });

  it("gives the focus to its heading, and does not take it back later", async () => {
    state = ok({ ...ready, destination: null });
    await showFinished();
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
    expect((await h1()).textContent).toBe("How should drafts sound?");
  });
});
