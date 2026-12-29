import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../../tests/setup/fake-port";
import type { ProviderType } from "@/shared/messaging/errors";
import { ProviderSettings } from "./provider-settings";

const ok = (data: object = {}) => Promise.resolve({ v: 1, ok: true, data });
const failed = () =>
  Promise.resolve({ v: 1, ok: false, error: { code: "E9", reason: "settings_unreadable" } });

const ADDRESSES: Record<ProviderType, string> = {
  openai: "https://api.openai.com",
  anthropic: "https://api.anthropic.com",
  gemini: "https://generativelanguage.googleapis.com",
  compatible: "https://a.invalid/v1",
  ollama: "http://localhost:11434",
};
type Secret = { status?: string; keyMode?: string; last4?: string } | null;
const entry = (provider: ProviderType, secret: Secret = {}, change: object = {}) => ({
  provider,
  model: `${provider}-model`,
  baseUrl: ADDRESSES[provider],
  lastTestedAt: "2026-01-01T00:00:00.000Z",
  secret: secret && {
    id: `provider:${provider}`,
    status: "ok",
    keyMode: "stored",
    last4: "4F2A",
    ...secret,
  },
  ...change,
});
const saved = (provider: ProviderType, secret: Secret = {}, change: object = {}) =>
  entry(provider, secret, { place: "cloud", ...change });
const destinationOf = (name: string) => ({
  destinationId: `to-${name}`,
  providerLabel: name,
  model: `${name}-model`,
  draftText: `Sends to ${name}.`,
  researchText: `Research with ${name}.`,
  icon: "cloud",
});

type Asked = { type?: string; origins?: string[]; provider?: string };
type Shown = { activeProvider: string | null; providers: object[]; tried: object[] };
let asked: Asked[] = [];
let settings: Shown;
let answers: Record<string, () => Promise<unknown>>;
let denied: string[] = [];
let signal = () => {};
const request = vi.fn<() => Promise<boolean>>();

const change = async (next: Partial<Shown>) => {
  settings = { ...settings, ...next };
  await act(async () => {
    signal();
    await Promise.resolve();
  });
};
const show = async (provider?: ProviderType) => {
  render(<ProviderSettings provider={provider} />);
  await waitFor(() => expect(screen.queryByText("Loading")).toBeNull());
};
const row = (name: string) => screen.getByRole("listitem", { name });
const inRow = (name: string) => within(row(name));
const click = (target: HTMLElement) => userEvent.click(target);
const pressIn = (name: string, label: string) =>
  click(inRow(name).getByRole("button", { name: label }));

beforeEach(() => {
  asked = [];
  denied = [];
  settings = {
    activeProvider: "anthropic",
    providers: [saved("openai"), saved("anthropic", { keyMode: "session" })],
    tried: [],
  };
  answers = {
    "settings.get": () => ok({ searchSource: "none", searchSecrets: [], ...settings }),
    "state.get": () =>
      ok({ destination: settings.activeProvider && destinationOf(settings.activeProvider) }),
    "settings.use-provider": () => ok(),
    "settings.remove-provider": () => ok(),
    "settings.list-models": () => ok({ models: [] }),
    "secret.delete": () => ok(),
    "settings.save-provider": () => ok({ destination: destinationOf("openai") }),
  };
  Element.prototype.scrollIntoView = vi.fn();
  request.mockReset().mockResolvedValue(true);
  const event = { addListener: vi.fn(), removeListener: vi.fn() };
  vi.stubGlobal("chrome", {
    permissions: {
      contains: ({ origins: [origin = ""] }: { origins: string[] }) =>
        Promise.resolve(!denied.includes(origin)),
      request: (wanted: Asked) => {
        asked.push(wanted);
        return request();
      },
      onAdded: event,
      onRemoved: event,
    },
    runtime: {
      id: "abcdefghijklmnopabcdefghijklmnop",
      sendMessage: (message: Asked) => {
        if (!message.type?.endsWith(".get")) asked.push(message);
        return answers[message.type ?? ""]?.();
      },
      onMessage: {
        addListener: (listener: (message: object, sender: object) => void) => {
          const before = signal;
          signal = () => {
            before();
            listener({ v: 1, type: "state.changed" }, { id: chrome.runtime.id });
          };
        },
        removeListener: vi.fn(),
      },
      connect: () => createFakePort().screen,
    },
  });
  signal = () => {};
  window.history.replaceState(null, "", "/app.html#/providers");
});

describe("the list of providers", () => {
  it("shows the active one first, with a line for drafts and one for research", async () => {
    await show();

    const names = screen.getAllByRole("listitem").map((one) => one.getAttribute("aria-labelledby"));
    expect(names.map((id) => document.getElementById(id ?? "")?.textContent)).toEqual([
      "Anthropic",
      "OpenAI",
    ]);
    expect(inRow("Anthropic").getByText("Active")).toBeTruthy();
    expect(inRow("OpenAI").queryByText("Active")).toBeNull();
    // These come with the state, which has an answer of its own.
    expect(await screen.findByText("Sends to anthropic.")).toBeTruthy();
    expect(screen.getByText("Research with anthropic.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("AI providers");
  });

  it("shows the model, the place and how the key is kept", async () => {
    await show();

    expect(inRow("OpenAI").getByText("openai-model")).toBeTruthy();
    expect(inRow("OpenAI").getByText("Cloud")).toBeTruthy();
    expect(inRow("OpenAI").getByText("Saved, ends in 4F2A")).toBeTruthy();
    expect(inRow("Anthropic").getByText("Forgotten when Chrome closes")).toBeTruthy();
  });

  it.each([
    ["ollama", "http://localhost:11434", "device", "On this device"],
    ["ollama", "http://localhost:11434", "cloud", "Cloud"],
    ["ollama", "https://ollama.invalid", "unknown", "Another computer"],
    ["compatible", "http://127.0.0.1:1234/v1", "unknown", "Not confirmed"],
  ] as const)("%s at %s, which is %s, is called %s", async (provider, baseUrl, place, words) => {
    settings = {
      activeProvider: null,
      providers: [saved(provider, null, { baseUrl, place })],
      tried: [],
    };
    await show();

    expect(screen.getByRole("listitem").textContent).toContain(words);
    if (place !== "device") expect(document.body.textContent).not.toContain("On this device");
  });

  it("says that it loads, and that the settings cannot be read", async () => {
    answers["settings.get"] = failed;
    render(<ProviderSettings />);
    expect(screen.getByText("Loading")).toBeTruthy();

    expect(await screen.findByText("Luddy could not read its settings.")).toBeTruthy();
    answers["settings.get"] = () => ok({ searchSource: "none", searchSecrets: [], ...settings });
    await click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("listitem", { name: "OpenAI" })).toBeTruthy();
  });

  it("without any it says so, and opens the choice", async () => {
    settings = { activeProvider: null, providers: [], tried: [] };
    await show();
    expect(screen.getByText("No AI connected. Luddy cannot draft or research yet.")).toBeTruthy();
    await click(screen.getByRole("button", { name: "Connect an AI" }));

    expect(document.activeElement?.getAttribute("role")).toBe("radio");
    await click(screen.getByRole("radio", { name: "OpenAI" }));
    expect(screen.getByRole("button", { name: "Test connection" })).toBeTruthy();
  });
});

describe("switching", () => {
  it("uses the chosen one, and the focus stays in its row", async () => {
    await show();
    await pressIn("OpenAI", "Use this");
    expect(asked).toMatchObject([{ type: "settings.use-provider", provider: "openai" }]);
    await change({ activeProvider: "openai" });

    expect(screen.getByText("Sends to openai.")).toBeTruthy();
    expect(screen.getByText("Research with openai.")).toBeTruthy();
    expect(screen.getAllByRole("listitem")[0]).toBe(row("OpenAI"));
    expect(document.activeElement?.textContent).toBe("OpenAI");
  });

  it("says in the row that it did not work, and can be repeated", async () => {
    await show();
    answers["settings.use-provider"] = failed;
    await pressIn("OpenAI", "Use this");
    expect(inRow("OpenAI").getByRole("alert").textContent).toContain(
      "Luddy could not change this. Try again.",
    );

    answers["settings.use-provider"] = () => ok();
    await pressIn("OpenAI", "Use this");
    await change({ activeProvider: "openai" });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("removing", () => {
  const remove = async (name: string) => {
    await pressIn(name, "Remove");
    return within(await screen.findByRole("alertdialog"));
  };

  it("asks first, and Cancel changes nothing", async () => {
    await show();
    const dialog = await remove("OpenAI");
    expect(dialog.getByText("Remove OpenAI?")).toBeTruthy();
    expect(
      dialog.getByText("Its key and model choice will be deleted from this device."),
    ).toBeTruthy();
    await click(dialog.getByRole("button", { name: "Cancel" }));

    expect(asked).toEqual([]);
    expect(document.activeElement).toBe(inRow("OpenAI").getByRole("button", { name: "Remove" }));
  });

  it("removes it, and the focus goes to the next row", async () => {
    await show();
    const dialog = await remove("Anthropic");
    await click(dialog.getByRole("button", { name: "Remove Anthropic" }));
    expect(asked).toMatchObject([{ type: "settings.remove-provider", provider: "anthropic" }]);
    await change({ activeProvider: null, providers: [saved("openai")] });

    await waitFor(() => expect(document.activeElement?.textContent).toBe("OpenAI"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // It was the active one, so another one is asked for.
    expect(
      screen.getByText("No AI is in use. Choose “Use this” beside the one that you want."),
    ).toBeTruthy();
  });

  it("after the last one the focus goes to Connect an AI", async () => {
    settings = { ...settings, activeProvider: "openai", providers: [saved("openai")] };
    await show();
    const dialog = await remove("OpenAI");
    await click(dialog.getByRole("button", { name: "Remove OpenAI" }));
    await change({ activeProvider: null, providers: [] });

    await waitFor(() => expect(document.activeElement?.textContent).toBe("Connect an AI"));
  });

  it("a failure stays in the question, which can be repeated", async () => {
    await show();
    answers["settings.remove-provider"] = failed;
    const dialog = await remove("OpenAI");
    await click(dialog.getByRole("button", { name: "Remove OpenAI" }));
    expect((await dialog.findByRole("alert")).textContent).toContain(
      "Luddy could not remove everything. Try again.",
    );

    answers["settings.remove-provider"] = () => ok();
    await click(dialog.getByRole("button", { name: "Remove OpenAI" }));
    await change({ providers: [saved("anthropic")] });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(asked).toHaveLength(2);
  });
});

describe("what is missing", () => {
  it("a session key that is gone is asked for again", async () => {
    const gone = saved("openai", { status: "gone", keyMode: "session", last4: "" });
    settings = { ...settings, providers: [gone] };
    await show();
    expect(
      inRow("OpenAI").getByText("Enter your key again. You chose not to store it."),
    ).toBeTruthy();
    await pressIn("OpenAI", "Enter key");

    expect(document.activeElement).toBe(screen.getByLabelText("API key", { selector: "input" }));
  });

  it("a damaged key can be deleted", async () => {
    settings = { ...settings, providers: [saved("openai", { status: "damaged" })] };
    await show();
    expect(
      inRow("OpenAI").getByText(
        "This key is damaged and cannot be read. Delete it and add it again.",
      ),
    ).toBeTruthy();
    await pressIn("OpenAI", "Delete key");
    expect(asked).toMatchObject([{ type: "secret.delete", id: "provider:openai" }]);
    await change({ providers: [saved("openai", null)] });

    expect(inRow("OpenAI").getByText("No key is saved.")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("OpenAI");
  });

  it("a model in Ollama's cloud is named as such", async () => {
    settings = { ...settings, providers: [saved("ollama", null)] };
    await show();

    expect(
      inRow("Ollama").getByText("This model runs in Ollama's cloud. Text leaves this device."),
    ).toBeTruthy();
  });

  it("access that Chrome has not given is asked for in the click", async () => {
    denied = ["https://api.openai.com/*"];
    await show();
    expect(
      await inRow("OpenAI").findByText("Chrome has not given Luddy access to api.openai.com."),
    ).toBeTruthy();
    expect(inRow("Anthropic").queryByText(/has not given/)).toBeNull();
    denied = [];
    await pressIn("OpenAI", "Allow access");

    expect(asked).toEqual([{ origins: ["https://api.openai.com/*"] }]);
    await waitFor(() => expect(inRow("OpenAI").queryByText(/has not given/)).toBeNull());
    expect(document.activeElement?.textContent).toBe("OpenAI");
  });

  it("says so again if the user declines", async () => {
    denied = ["https://api.openai.com/*"];
    request.mockResolvedValue(false);
    await show();
    await inRow("OpenAI").findByRole("button", { name: "Allow access" });
    await pressIn("OpenAI", "Allow access");

    expect(inRow("OpenAI").getByText(/has not given/)).toBeTruthy();
  });
});

describe("what was only tried", () => {
  it("is in the list, cannot be used, and can be removed", async () => {
    settings = { ...settings, tried: [entry("compatible", { last4: "wxyz" })] };
    await show();
    const own = inRow("OpenAI-compatible");

    expect(own.getByText("Not tested")).toBeTruthy();
    expect(own.getByText("Saved, ends in wxyz")).toBeTruthy();
    expect(own.queryByRole("button", { name: "Use this" })).toBeNull();
    expect(own.getByRole("button", { name: "Remove" })).toBeTruthy();
  });

  it("beside a setup that works can be dropped alone", async () => {
    settings = { ...settings, tried: [entry("openai", { last4: "wxyz" }, { model: "newer" })] };
    await show();
    expect(
      inRow("OpenAI").getByText(
        "You also entered newer with a key that ends in wxyz. It has not passed a test, so Luddy does not use it.",
      ),
    ).toBeTruthy();
    await pressIn("OpenAI", "Discard this change");

    expect(asked).toMatchObject([
      { type: "settings.remove-provider", provider: "openai", onlyTried: true },
    ]);
    await change({ tried: [] });
    expect(document.activeElement?.textContent).toBe("OpenAI");
  });
});

describe("editing and adding", () => {
  it("opens the form in the row, filled in, and closes it again", async () => {
    await show();
    await pressIn("OpenAI", "Edit");
    const model = inRow("OpenAI").getByLabelText<HTMLInputElement>("Model");
    expect(model.value).toBe("openai-model");
    expect(inRow("OpenAI").queryByRole("button", { name: "Edit" })).toBeNull();
    await pressIn("OpenAI", "Close");

    expect(document.activeElement).toBe(inRow("OpenAI").getByRole("button", { name: "Edit" }));
  });

  it("shows what is stored now, and not what was typed before it was closed", async () => {
    await show();
    await pressIn("OpenAI", "Edit");
    await userEvent.type(inRow("OpenAI").getByLabelText("Model"), "-typed");
    await userEvent.type(inRow("OpenAI").getByLabelText("API key", { selector: "input" }), "typed");
    await pressIn("OpenAI", "Close");
    await pressIn("OpenAI", "Edit");

    expect(inRow("OpenAI").getByLabelText<HTMLInputElement>("Model").value).toBe("openai-model");
    expect(
      inRow("OpenAI").getByLabelText<HTMLInputElement>("API key", { selector: "input" }).value,
    ).toBe("");
  });

  it("adds one that is not there yet", async () => {
    await show();
    await click(screen.getByRole("button", { name: "Add a provider" }));

    const names = screen.getAllByRole("radio").map((one) => one.getAttribute("value"));
    expect(names).not.toContain("openai");
    expect(names).toContain("ollama");
    expect(document.activeElement?.getAttribute("role")).toBe("radio");
  });

  it("the address opens the form of one provider", async () => {
    await show("openai");
    expect(inRow("OpenAI").getByRole("button", { name: "Test connection" })).toBeTruthy();
  });

  it("the address opens the form of a provider that is not set up", async () => {
    await show("ollama");

    expect(screen.getByRole("radio", { name: "Ollama" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Address")).toBeTruthy();
  });
});
