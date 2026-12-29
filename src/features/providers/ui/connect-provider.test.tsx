import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../../tests/setup/fake-port";
import { providers } from "@/shared/i18n/en/providers";
import type { AppError } from "@/shared/messaging/errors";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";
import { ConnectProvider } from "./connect-provider";

// As in the first release, which has no search service.
vi.mock("@/shared/config/build-parts", async (importActual) => ({
  ...(await importActual<object>()),
  SEARCH_SERVICE_IDS: [],
}));

const KEY = "made-up-words-for-a-test-wxyz";
const MODEL = "gpt-6.2-sol";
const destination = {
  destinationId: "destination-1",
  providerLabel: "OpenAI",
  model: MODEL,
  draftText: `Sends to OpenAI, ${MODEL}.`,
  researchText: "made up",
  icon: "cloud",
};
const ok = (data: object = {}) => Promise.resolve({ v: 1, ok: true, data });
const failed = (error: AppError) => Promise.resolve({ v: 1, ok: false, error });

const NO_SETTINGS = {
  activeProvider: null,
  searchSource: "none",
  providers: [] as object[],
  tried: [] as object[],
  searchSecrets: [],
};
let settings = NO_SETTINGS;
let changed: (message: object) => void = () => undefined;
const signal = () => act(() => changed({ v: 1, type: "state.changed" }));
const entryOf = (provider: string, change: object = {}) => ({
  provider,
  model: MODEL,
  baseUrl: "https://api.openai.com",
  lastTestedAt: null,
  secret: { id: `provider:${provider}`, status: "ok", keyMode: "stored", last4: "wxyz" },
  ...change,
});

/** Everything that the page asks of Chrome or the worker, in order. */
let asked: { type?: string; origins?: string[] }[] = [];
let answers: Record<string, () => Promise<unknown>> = {};
let port: chrome.runtime.Port | null = null;
let isClosed = false;
const request = vi.fn<() => Promise<boolean>>();

const kinds = () => asked.map(({ type, origins }) => type ?? origins?.join());
const button = (name: string) => screen.getByRole("button", { name });
const keyField = () => screen.getByLabelText<HTMLInputElement>("API key", { selector: "input" });
const modelField = () => screen.getByLabelText<HTMLInputElement>("Model");

beforeEach(() => {
  asked = [];
  settings = NO_SETTINGS;
  port = null;
  isClosed = false;
  answers = {
    "settings.get": () => ok(settings),
    "settings.save-provider": () => ok({ destination }),
    "secret.set": () => {
      settings = { ...settings, tried: [entryOf("openai")] };
      return ok({ last4: "wxyz" });
    },
    "settings.use-provider": () => ok(),
  };
  request.mockReset().mockResolvedValue(true);
  vi.stubGlobal("chrome", {
    permissions: {
      contains: () => Promise.resolve(false),
      request: (wanted: { origins: string[] }) => {
        asked.push(wanted);
        return request();
      },
    },
    runtime: {
      sendMessage: (message: { type: string }) => {
        if (message.type !== "settings.get") asked.push(message);
        return answers[message.type]?.();
      },
      onMessage: {
        addListener: (listener: typeof changed) => (changed = listener),
        removeListener: vi.fn(),
      },
      connect: () => {
        const { worker, screen: own } = createFakePort();
        port = worker;
        worker.onMessage.addListener((message: { kind: string }) => {
          asked.push({ type: `job ${message.kind}`, ...message });
        });
        worker.onDisconnect.addListener(() => (isClosed = true));
        return own;
      },
    },
  });
  window.history.replaceState(null, "", "/app.html#/connect");
});

const chooseOpenAi = async () => {
  render(<ConnectProvider />);
  await userEvent.click(screen.getByRole("radio", { name: "OpenAI" }));
};
/** Fills in the key and starts the test. */
const startTest = async () => {
  await chooseOpenAi();
  await userEvent.type(keyField(), KEY);
  await userEvent.click(button("Test connection"));
  await screen.findByRole("button", { name: "Cancel" });
  await waitFor(() => expect(port).not.toBeNull());
};
const finish = (event: object) => {
  const { requestId } = asked.findLast(({ type }) => type === "job test") as {
    requestId?: string;
  };
  return act(async () => {
    port?.postMessage({ v: 1, requestId, ...event });
    await Promise.resolve();
  });
};
const succeed = () => finish({ type: "result", result: { kind: "test", target: "openai" } });

describe("the choices", () => {
  it("are five in two groups, none selected, and no field is shown", () => {
    render(<ConnectProvider />);

    const names = screen.getAllByRole("radio").map((one) => {
      expect(one.getAttribute("aria-checked")).toBe("false");
      return document.getElementById(one.getAttribute("aria-labelledby") ?? "")?.textContent;
    });
    expect(names).toEqual(["OpenAI", "Anthropic", "Google Gemini", "OpenAI-compatible", "Ollama"]);
    expect(screen.getByText("Cloud, uses your own account")).toBeDefined();
    expect(screen.getByText("On this computer or your own endpoint")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Test connection" })).toBeNull();
  });

  it("all can be chosen, and those that this build leaves out are not there", async () => {
    render(<ConnectProvider />);
    for (const type of PROVIDERS_IN_BUILD) {
      const choice = screen.getByRole("radio", { name: providers.names[type] });
      await userEvent.click(choice);
      expect(choice.getAttribute("aria-checked")).toBe("true");
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(providers.names[type]);
    }
    expect(screen.getAllByRole("radio", { name: /AI|a/i }).length).toBeGreaterThan(0);
  });

  it.each([
    ["OpenAI", false],
    ["Anthropic", false],
    ["Google Gemini", true],
    ["OpenAI-compatible", true],
    ["Ollama", true],
  ])("%s says before the setup that it does not check claims: %s", (name, isSaid) => {
    render(<ConnectProvider />);
    const id = screen.getByRole("radio", { name }).getAttribute("aria-describedby") ?? "";

    const words = document.getElementById(id)?.textContent ?? "";
    expect(words.includes("Luddy lists claims but does not check them.")).toBe(isSaid);
    // No search service is in this build, so none is promised.
    expect(words).not.toContain("search key");
  });
});

describe("the fields", () => {
  it("appear under the name of the provider without taking the focus", async () => {
    await chooseOpenAi();

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("OpenAI");
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "OpenAI" }));
    expect(keyField().type).toBe("password");
    expect(modelField().value).toBe(MODEL);
    expect(
      screen.getByRole("radio", { name: "Keep on this device, encrypted" }).ariaChecked ??
        screen
          .getByRole("radio", { name: "Keep on this device, encrypted" })
          .getAttribute("aria-checked"),
    ).toBe("true");
    const link = screen.getByRole("link", { name: "Get a key from OpenAI (opens in new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("switching the provider keeps what was typed", async () => {
    await chooseOpenAi();
    await userEvent.type(keyField(), KEY);
    await userEvent.click(screen.getByRole("radio", { name: "Forget when Chrome closes" }));
    await userEvent.click(screen.getByRole("radio", { name: "Anthropic" }));
    expect(keyField().value).toBe("");
    expect(modelField().value).toBe("claude-opus-5-6");
    await userEvent.type(modelField(), "-2");
    await userEvent.click(screen.getByRole("radio", { name: "OpenAI" }));

    expect(keyField().value).toBe(KEY);
    expect(modelField().value).toBe(MODEL);
    expect(
      screen.getByRole("radio", { name: "Forget when Chrome closes" }).getAttribute("aria-checked"),
    ).toBe("true");
    await userEvent.click(screen.getByRole("radio", { name: "Anthropic" }));
    expect(modelField().value).toBe("claude-opus-5-6-2");
  });

  it("an empty key is an error at its field, and nothing is asked or sent", async () => {
    await chooseOpenAi();
    await userEvent.type(keyField(), "   ");
    await userEvent.click(button("Test connection"));

    expect(screen.getByRole("alert").textContent).toBe("Enter your API key.");
    expect(document.activeElement).toBe(keyField());
    expect(keyField().getAttribute("aria-invalid")).toBe("true");
    expect(asked).toEqual([]);
    await userEvent.type(keyField(), "k");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("so is an empty model", async () => {
    await chooseOpenAi();
    await userEvent.type(keyField(), KEY);
    await userEvent.clear(modelField());
    await userEvent.click(button("Test connection"));

    expect(screen.getByRole("alert").textContent).toBe("Enter a model.");
    expect(document.activeElement).toBe(modelField());
  });
});

describe("the test", () => {
  it("asks for access in the click itself, before anything is waited for", async () => {
    await chooseOpenAi();
    await userEvent.type(keyField(), KEY);
    act(() => button("Test connection").click());

    expect(asked).toEqual([{ origins: ["https://api.openai.com/*"] }]);
    await waitFor(() => expect(port).not.toBeNull());
  });

  it("saves, then tests exactly the destination that the worker named", async () => {
    await startTest();

    expect(asked.slice(1)).toMatchObject([
      {
        type: "settings.save-provider",
        provider: "openai",
        model: MODEL,
        baseUrl: "https://api.openai.com",
      },
      {
        type: "secret.set",
        id: "provider:openai",
        value: KEY,
        keyMode: "stored",
        baseUrl: "https://api.openai.com",
      },
      { type: "job test", kind: "test", target: "openai", destinationId: "destination-1" },
    ]);
    expect(screen.getByText("Testing the connection to OpenAI")).toBeDefined();
    expect(screen.getByText(/short fixed message and no LinkedIn content/)).toBeDefined();
    expect(document.activeElement).toBe(button("Cancel"));
  });

  it("the key goes to the worker once, and is then gone from the page", async () => {
    await startTest();
    expect(asked.filter((one) => JSON.stringify(one).includes(KEY))).toHaveLength(1);
    await finish({
      type: "error",
      error: { code: "E4", reason: "time_limit", provider: "openai" },
    });

    expect(keyField().value).toBe("");
    expect(document.body.innerHTML).not.toContain(KEY);
    signal();
    expect(
      (await screen.findByText(/The key that ends in wxyz has not worked yet\./)).textContent,
    ).toContain("The next test uses it again, unless you enter another one.");
    // Also after a look at another provider, the saved key is good for another try.
    await userEvent.click(screen.getByRole("radio", { name: "Anthropic" }));
    expect(screen.queryByText(/wxyz/)).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "OpenAI" }));
    await userEvent.click(button("Test connection"));
    await waitFor(() => expect(kinds().filter((kind) => kind === "job test")).toHaveLength(2));
    expect(kinds().filter((kind) => kind === "secret.set")).toHaveLength(1);
  });

  it("makes the provider active only after it answered", async () => {
    await startTest();
    expect(kinds()).not.toContain("settings.use-provider");
    await succeed();

    expect(
      (await screen.findByText(`Connected. ${MODEL} replied.`)).closest("[role=status]"),
    ).not.toBeNull();
    expect(asked.at(-1)).toMatchObject({ type: "settings.use-provider", provider: "openai" });
    expect(screen.getByText(destination.draftText)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
    await userEvent.click(button("Continue"));
    expect(window.location.hash).toBe("#/finish");
  });

  it("Cancel stops it", async () => {
    await startTest();
    await userEvent.click(button("Cancel"));

    expect(isClosed).toBe(true);
    expect(screen.getByText(/^Cancelled\./)).toBeDefined();
    expect(document.activeElement).toBe(button("Test connection"));
    expect(kinds()).not.toContain("settings.use-provider");
  });

  it("Cancel while saving starts no test", async () => {
    let goOn = () => {};
    answers["settings.save-provider"] = () =>
      new Promise((resolve) => (goOn = () => resolve({ v: 1, ok: true, data: { destination } })));
    await chooseOpenAi();
    await userEvent.type(keyField(), KEY);
    await userEvent.click(button("Test connection"));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await act(async () => {
      goOn();
      await Promise.resolve();
    });

    expect(kinds()).not.toContain("secret.set");
    expect(port).toBeNull();
  });

  it("a change of the fields after it takes the result away", async () => {
    await startTest();
    await succeed();
    await screen.findByText(/^Connected\./);
    await userEvent.type(modelField(), "x");

    expect(screen.queryByText(/^Connected\./)).toBeNull();
    expect(button("Test connection")).toBeDefined();
  });
});

describe("a test that fails", () => {
  const failWith = async (error: AppError) => {
    await startTest();
    await finish({ type: "error", error });
    return screen.findByRole("alert");
  };

  it.each([
    ["E1", "OpenAI did not accept your key.", "Check key"],
    ["E2", `OpenAI does not offer the model “${MODEL}”`, "Choose a model"],
    ["E3", "Your OpenAI account has reached its limit", "Switch provider"],
    ["E4", "OpenAI took too long to answer.", "Try again"],
    ["E5", "This computer is offline.", "Try again"],
  ] as const)("%s has its message and its action", async (code, message, action) => {
    const alert = await failWith({ code, reason: "made_up", provider: "openai" });

    expect(alert.textContent).toContain(message);
    expect(alert.textContent).not.toContain("made_up");
    expect(within(alert).getByRole("button", { name: action })).toBeDefined();
    // Cancel had the focus and is gone.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(alert)).toBe(true);
    expect(kinds()).not.toContain("settings.use-provider");
  });

  it.each([
    ["E1", "Check key", () => keyField()],
    ["E2", "Choose a model", () => modelField()],
    ["E3", "Switch provider", () => screen.getByRole("radio", { name: "OpenAI" })],
  ] as const)("%s: the action leads to the place to fix it", async (code, action, place) => {
    await failWith({ code, reason: "made_up", provider: "openai" });
    await userEvent.click(button(action));

    expect(document.activeElement).toBe(place());
  });

  it("changed settings are explained, and it can be tried again", async () => {
    const alert = await failWith({ code: "policy", reason: "destination_changed" });

    expect(alert.textContent).toContain("Your AI or search settings changed");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeDefined();
  });

  it("without consent the first step opens", async () => {
    await startTest();
    await finish({ type: "error", error: { code: "policy", reason: "consent_missing" } });

    await waitFor(() => expect(window.location.hash).toBe("#/consent"));
  });
});

describe("before the test", () => {
  const start = async () => {
    await chooseOpenAi();
    await userEvent.type(keyField(), KEY);
    await userEvent.click(button("Test connection"));
  };

  it("E13: Chrome gives no access, nothing is saved, and Allow access asks again", async () => {
    request.mockResolvedValueOnce(false);
    await start();
    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("Chrome has not given Luddy access to api.openai.com.");
    expect(kinds()).toEqual(["https://api.openai.com/*"]);
    expect(keyField().value).toBe(KEY);
    act(() => within(alert).getByRole("button", { name: "Allow access" }).click());
    expect(kinds()).toEqual(["https://api.openai.com/*", "https://api.openai.com/*"]);
    await waitFor(() => expect(port).not.toBeNull());
  });

  it.each(["settings.save-provider", "secret.set"])(
    "nothing is sent if %s fails, and the key stays in its field",
    async (type) => {
      answers[type] = () => failed({ code: "E9", reason: "internal_error" });
      await start();

      expect((await screen.findByRole("alert")).textContent).toContain(
        "Luddy could not save this, so nothing was sent.",
      );
      expect(port).toBeNull();
      expect(keyField().value).toBe(KEY);
    },
  );

  it("nothing is sent without a destination", async () => {
    answers["settings.save-provider"] = () => ok({ destination: null });
    await start();

    expect(await screen.findByRole("alert")).toBeDefined();
    expect(port).toBeNull();
  });
});

it("can be skipped, and says what that means", async () => {
  render(<ConnectProvider />);
  expect(
    screen.getByText("Luddy cannot draft or research until an AI is connected."),
  ).toBeDefined();
  await userEvent.click(button("Skip for now"));

  expect(window.location.hash).toBe("#/finish");
  expect(asked).toEqual([]);
});
