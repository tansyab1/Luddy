/** The two providers whose address the user enters: a custom endpoint and Ollama. */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../../tests/setup/fake-port";
import type { AppError } from "@/shared/messaging/errors";
import { ConnectProvider } from "./connect-provider";

const ID = "abcdefghijklmnopabcdefghijklmnop";
const KEY = "made-up-words-for-a-test-wxyz";
const ok = (data: object = {}) => Promise.resolve({ v: 1, ok: true, data });
const failed = (error: AppError) => Promise.resolve({ v: 1, ok: false, error });
const destination = {
  destinationId: "destination-1",
  providerLabel: "made up",
  model: "m",
  draftText: "Made-up line.",
  researchText: "made up",
  icon: "unknown",
};

type Asked = { type?: string; kind?: string; baseUrl?: string; origins?: string[] };
let asked: Asked[] = [];
let answers: Record<string, () => Promise<unknown>> = {};
let settings: object = {};
let port: chrome.runtime.Port | null = null;
let hasAccess = false;
const request = vi.fn<() => Promise<boolean>>();

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: "input" });
const kinds = () => asked.map(({ type, origins }) => type ?? origins?.join());
const choose = async (name: string) => {
  render(<ConnectProvider />);
  await userEvent.click(screen.getByRole("radio", { name }));
};
const enter = async (name: string, value: string) => {
  await userEvent.clear(field(name));
  if (value) await userEvent.type(field(name), value.replace(/[[{]/g, "$&$&"));
};
const failTest = async (error: AppError) => {
  await waitFor(() => expect(kinds()).toContain("job test"));
  const { requestId } = asked.findLast(({ type }) => type === "job test") as { requestId?: string };
  await act(async () => {
    port?.postMessage({ v: 1, requestId, type: "error", error });
    await Promise.resolve();
  });
  return screen.findByRole("alert");
};
const models = (...list: [string, "local" | "cloud"][]) =>
  ok({ models: list.map(([name, runs]) => ({ name, runs })) });

beforeEach(() => {
  asked = [];
  port = null;
  hasAccess = false;
  settings = { activeProvider: null, providers: [], tried: [], searchSecrets: [] };
  answers = {
    "settings.get": () => ok(settings),
    "settings.list-models": () => models(["llama:8b", "local"], ["big:cloud", "cloud"]),
    "settings.save-provider": () => ok({ destination }),
    "secret.set": () => ok({ last4: "wxyz" }),
    "settings.use-provider": () => ok(),
  };
  // jsdom has no layout, and Radix scrolls in its list.
  Element.prototype.scrollIntoView = vi.fn();
  request.mockReset().mockResolvedValue(true);
  vi.stubGlobal("chrome", {
    permissions: {
      contains: () => Promise.resolve(hasAccess),
      request: (wanted: Asked) => {
        asked.push(wanted);
        return request();
      },
    },
    runtime: {
      id: ID,
      sendMessage: (message: Asked) => {
        if (message.type !== "settings.get") asked.push(message);
        return answers[message.type ?? ""]?.();
      },
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      connect: () => {
        const { worker, screen: own } = createFakePort();
        port = worker;
        worker.onMessage.addListener((message: Asked) => {
          asked.push({ ...message, type: `job ${message.kind}` });
        });
        return own;
      },
    },
  });
  window.history.replaceState(null, "", "/app.html#/connect");
});

describe("a custom endpoint", () => {
  const WRONG_HTTPS = "Plain HTTP works only for this computer. Use https:// instead.";
  const INCOMPLETE = "Enter a full address that starts with https://.";

  it.each([
    ["", INCOMPLETE],
    ["api.example.com/v1", INCOMPLETE],
    ["http://example.com", WRONG_HTTPS],
    ["http://192.168.1.5:8080", WRONG_HTTPS],
    ["https://user@host", "Leave out user names, passwords and everything from # on."],
    ["https://a.invalid/v1#x", "Leave out user names, passwords and everything from # on."],
    ["https://www.linkedin.com/v1", "Luddy sends nothing to LinkedIn. Enter your AI's address."],
  ])("%s is explained at the field, and nothing is asked or sent", async (address, message) => {
    await choose("OpenAI-compatible");
    await enter("Base URL", address);
    await enter("Model", "m");
    await userEvent.click(button("Test connection"));

    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(field("Base URL").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field("Base URL"));
    expect(asked).toEqual([]);
    await userEvent.type(field("Base URL"), "x");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("needs no key, and asks for access to its own origin only", async () => {
    await choose("OpenAI-compatible");
    await enter("Base URL", " https://a.invalid:8443/v1 ");
    await enter("Model", "m");
    await userEvent.click(button("Test connection"));
    await waitFor(() => expect(kinds()).toContain("job test"));

    expect(asked).toMatchObject([
      { origins: ["https://a.invalid:8443/*"] },
      { type: "settings.save-provider", baseUrl: "https://a.invalid:8443/v1", model: "m" },
      { type: "job test" },
    ]);
  });

  it("on this computer it says before the test how much text Luddy assumes", async () => {
    await choose("OpenAI-compatible");
    await enter("Base URL", "https://a.invalid/v1");
    expect(screen.queryByText(/assumes 8,192 tokens/)).toBeNull();
    await enter("Base URL", "http://localhost:1234/v1");

    expect(screen.getByText(/assumes 8,192 tokens/).textContent).toBe(
      "Luddy cannot see how much text this server accepts and assumes 8,192 tokens. A server set lower may cut the text without saying so. Set its context size to 8,192 or more.",
    );
  });

  it("another origin asks for the key again", async () => {
    const secret = { id: "provider:compatible", status: "ok", keyMode: "stored", last4: "wxyz" };
    const entry = { provider: "compatible", model: "m", lastTestedAt: null, secret };
    settings = { ...settings, providers: [{ ...entry, baseUrl: "https://a.invalid/v1" }] };
    await choose("OpenAI-compatible");
    expect(await screen.findByText(/A key that ends in wxyz is saved\./)).toBeDefined();
    expect(field("Base URL").value).toBe("https://a.invalid/v1");
    await enter("Base URL", "https://b.invalid/v1");
    expect(screen.queryByText(/A key that ends in wxyz is saved\./)).toBeNull();
    await userEvent.click(button("Test connection"));

    expect(screen.getByRole("alert").textContent).toBe(
      "The key was saved for another address. Enter the key for this one.",
    );
    expect(asked).toEqual([]);
    await userEvent.type(field("API key (optional)"), KEY);
    await userEvent.click(button("Test connection"));
    await waitFor(() => expect(kinds()).toContain("secret.set"));
  });

  it("that is an Ollama leads to the form for it, with the address", async () => {
    await choose("OpenAI-compatible");
    await enter("Base URL", "http://localhost:11434/v1");
    await enter("Model", "m");
    await userEvent.click(button("Test connection"));
    const alert = await failTest({ code: "E9", reason: "is_ollama", provider: "compatible" });

    expect(alert.textContent).toContain("This address is Ollama. Set it up under Ollama instead.");
    await userEvent.click(within(alert).getByRole("button", { name: "Set up Ollama" }));
    const ollama = screen.getByRole("radio", { name: "Ollama" });
    expect(ollama.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(ollama);
    expect(field("Address").value).toBe("http://localhost:11434");
  });
});

describe("Ollama", () => {
  const find = async () => {
    await choose("Ollama");
    await userEvent.click(button("Find installed models"));
  };
  const chooseModel = async (name: string) => {
    await userEvent.click(await screen.findByRole("combobox", { name: "Model" }));
    await userEvent.click(await screen.findByRole("option", { name }));
  };

  it("has its usual address, no key, and nothing is asked before a click", async () => {
    await choose("Ollama");

    expect(field("Address").value).toBe("http://127.0.0.1:11434");
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Test connection" })).toBeNull();
    expect(asked).toEqual([]);
  });

  it("lists the installed models at once if Chrome has already given access", async () => {
    hasAccess = true;
    await choose("Ollama");

    expect(await screen.findByRole("combobox", { name: "Model" })).toBeDefined();
    expect(kinds()).toEqual(["settings.list-models"]);
  });

  it("asks for access in the click, lists the models and tests the chosen one", async () => {
    await find();
    await chooseModel("llama:8b");
    await userEvent.click(button("Test connection"));
    await waitFor(() => expect(kinds()).toContain("job test"));

    expect(asked.slice(0, 2)).toMatchObject([
      { origins: ["http://127.0.0.1:11434/*"] },
      { type: "settings.list-models", baseUrl: "http://127.0.0.1:11434" },
    ]);
    expect(asked.find(({ type }) => type === "settings.save-provider")).toMatchObject({
      provider: "ollama",
      model: "llama:8b",
    });
    expect(kinds()).not.toContain("secret.set");
  });

  it("asks for a model instead of choosing one", async () => {
    await find();
    await screen.findByRole("combobox", { name: "Model" });
    await userEvent.click(button("Test connection"));

    expect(screen.getByRole("alert").textContent).toBe("Choose a model.");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Model" }));
    expect(kinds()).not.toContain("settings.save-provider");
  });

  it("says that a cloud model's text leaves the device", async () => {
    await find();
    await chooseModel("big:cloud (Ollama's cloud)");

    expect(
      screen.getByText("This model runs in Ollama's cloud. Text leaves this device."),
    ).toBeDefined();
  });

  it("never says that an Ollama on another computer is on this device", async () => {
    await choose("Ollama");
    await enter("Address", "https://ollama.a.invalid");
    await userEvent.click(button("Find installed models"));
    await chooseModel("llama:8b");

    expect(
      screen.getByText("This Ollama is on another computer. Text leaves this device."),
    ).toBeDefined();
    expect(screen.getByRole("region", { name: "Ollama" }).textContent).not.toMatch(
      /on this device|stays/i,
    );
  });

  it("another address takes the list away", async () => {
    await find();
    await chooseModel("llama:8b");
    await userEvent.type(field("Address"), "1");

    expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
    expect(button("Find installed models")).toBeDefined();
  });

  it("without models it says what to do, and can check again", async () => {
    answers["settings.list-models"] = () => models();
    await find();

    expect(
      await screen.findByText(
        "Ollama is running but has no models. Install one, then choose Check again.",
      ),
    ).toBeDefined();
    answers["settings.list-models"] = () => models(["llama:8b", "local"]);
    await userEvent.click(button("Check again"));
    const list = await screen.findByRole("combobox", { name: "Model" });
    await waitFor(() => expect(document.activeElement).toBe(list));
  });

  it("E11: names the address, and Test again asks once more", async () => {
    answers["settings.list-models"] = () =>
      failed({ code: "E11", reason: "connection_failed", provider: "ollama" });
    await find();
    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain(
      "Luddy cannot reach Ollama at http://127.0.0.1:11434. Start Ollama, or check the address, then choose Test again.",
    );
    await userEvent.click(within(alert).getByRole("button", { name: "Test again" }));
    await waitFor(() =>
      expect(kinds().filter((kind) => kind === "settings.list-models")).toHaveLength(2),
    );
  });

  it("E13: Chrome gives no access, so nothing is asked", async () => {
    request.mockResolvedValueOnce(false);
    await find();
    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("Chrome has not given Luddy access to 127.0.0.1:11434.");
    expect(kinds()).not.toContain("settings.list-models");
    await userEvent.click(within(alert).getByRole("button", { name: "Allow access" }));
    expect(await screen.findByRole("combobox", { name: "Model" })).toBeDefined();
  });

  describe("that refuses Luddy (E12)", () => {
    const showFix = async () => {
      await find();
      await chooseModel("llama:8b");
      await userEvent.click(button("Test connection"));
      const alert = await failTest({ code: "E12", reason: "origin_blocked", provider: "ollama" });
      await userEvent.click(within(alert).getByRole("button", { name: "Show the fix" }));
      return screen.getByRole("region", { name: "Allow Luddy in Ollama" });
    };

    it.each(["macOS", "Windows", "Linux"])("shows the steps for %s", async (system) => {
      const fix = await showFix();
      await userEvent.click(within(fix).getByRole("tab", { name: system }));
      const words = fix.textContent;

      expect(words).toContain(`OLLAMA_ORIGINS=chrome-extension://${ID}`);
      expect(words).toContain(
        "Do not allow all extensions: that would let any of them use your models.",
      );
      expect(words).toContain("comma");
      expect(words).not.toContain("*");
      expect(words).not.toMatch(/0\.0\.0\.0|OLLAMA_HOST|https?:\/\//);
      const origins = words.match(/chrome-extension:\/\/[a-p]{0,32}/g) ?? [];
      expect(new Set(origins)).toEqual(new Set([`chrome-extension://${ID}`]));
    });

    it("gives the focus to the steps, and the test can be run again there", async () => {
      const fix = await showFix();
      const heading = within(fix).getByRole("heading", { name: "Allow Luddy in Ollama" });
      expect(document.activeElement).toBe(heading);
      await userEvent.click(within(fix).getByRole("button", { name: "Test again" }));

      await waitFor(() => expect(kinds().filter((kind) => kind === "job test")).toHaveLength(2));
    });
  });
});
