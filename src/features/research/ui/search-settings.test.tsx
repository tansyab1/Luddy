import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../../tests/setup/fake-port";
import type { JobEvent } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { SearchSettings } from "./search-settings";

/** The services of this build. A test can take them away, or put a made-up one in their place. */
const build = vi.hoisted(() => ({ services: [] as object[] }));
vi.mock("../domain/search-service", async (load) => ({
  ...(await load<object>()),
  get SERVICE_DESCRIPTIONS() {
    return build.services;
  },
}));

const tavily = {
  id: "tavily",
  label: "Tavily",
  origin: "https://api.tavily.com",
  pricingUrl: "https://docs.tavily.com/documentation/api-credits",
  dataNotice: "Tavily's terms allow it to keep and use search queries.",
};
const OWN = "Your AI provider's own search";
const SERVICE = "Tavily, with your own key";
const NONE = "No search: list claims only";
const EMPTY = "No search source. Research will list claims without checking them.";
const KEY = "tvly-made-up-key-1234";

const ok = (data: object = {}) => Promise.resolve({ v: 1, ok: true, data });
const failed = (error: AppError) => Promise.resolve({ v: 1, ok: false, error });
const secret = (change: object = {}) => ({
  id: "search:tavily",
  status: "ok",
  keyMode: "stored",
  last4: "4F2A",
  ...change,
});

type Asked = Record<string, unknown>;
let asked: Asked[] = [];
let settings: Record<string, unknown>;
let answers: Record<string, () => Promise<unknown>>;
let ports: ReturnType<typeof createFakePort>[] = [];
let listeners: ((message: object, sender: object) => void)[] = [];
let denied: string[] = [];
const request = vi.fn<() => Promise<boolean>>();

const signal = () =>
  act(async () => {
    for (const listener of listeners) listener({ v: 1, type: "state.changed" }, {});
    await Promise.resolve();
  });
const show = async () => {
  render(<SearchSettings />);
  await waitFor(() => expect(screen.queryByText("Loading")).toBeNull());
};
const user = userEvent.setup();
const radio = (name: string) => screen.getByRole("radio", { name });
const keyField = () => screen.getByLabelText("API key", { selector: "input" });
const isChosen = (name: string) => radio(name).getAttribute("aria-checked") === "true";
const press = (name: string) => user.click(screen.getByRole("button", { name }));
const sent = (type: string) => asked.filter((one) => one.type === type);
const jobs = () => asked.filter((one) => one.kind === "test");
const answerJob = (fields: object) =>
  act(async () => {
    const event = { v: 1, requestId: jobs().at(-1)?.requestId, ...fields } as JobEvent;
    ports.at(-1)?.worker.postMessage(event);
    await Promise.resolve();
  });
const enterKey = async () => {
  await user.click(radio(SERVICE));
  await user.type(keyField(), KEY);
  await press("Save and test");
  await waitFor(() => expect(jobs()).toHaveLength(1));
};

beforeEach(() => {
  asked = [];
  ports = [];
  listeners = [];
  denied = [];
  build.services = [tavily];
  settings = {
    activeProvider: "openai",
    searchSource: "none",
    providers: [],
    tried: [],
    searchSecrets: [],
    triedSearchSecrets: [],
  };
  answers = { "settings.get": () => ok(settings), "secret.set": () => ok({ last4: "1234" }) };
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
      sendMessage: (message: Asked) => {
        asked.push(message);
        return (answers[message.type as string] ?? ok)();
      },
      onMessage: {
        addListener: (listener: (typeof listeners)[number]) => listeners.push(listener),
        removeListener: vi.fn(),
      },
      connect: () => {
        const port = createFakePort();
        port.worker.onMessage.addListener((message: Asked) => asked.push(message));
        ports.push(port);
        return port.screen;
      },
    },
  });
  window.history.replaceState(null, "", "/app.html#/search");
});

describe("the search source", () => {
  it("says for each option where queries go and that they may cost money", async () => {
    await show();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Evidence search");
    const group = screen.getByRole("radiogroup", { name: "Search source in use" });
    expect(within(group).getAllByRole("radio")).toHaveLength(3);
    const described = (name: string) =>
      document.getElementById(radio(name).getAttribute("aria-describedby") ?? "")?.textContent;
    expect(described(OWN)).toBe("Queries go to OpenAI, which may charge you for each search.");
    expect(described(SERVICE)).toBe(
      "Queries go to Tavily, which may charge you for each search. Tavily's terms allow it to keep and use search queries.",
    );
    expect(described(NONE)).toBe("Luddy sends no search queries.");
    expect(screen.getByText(EMPTY)).toBeTruthy();
  });

  it("links to the prices of what can be chosen", async () => {
    await show();

    const links = screen.getAllByRole<HTMLAnchorElement>("link");
    expect(links.map(({ href, rel }) => [href, rel])).toEqual([
      ["https://developers.openai.com/api/docs/pricing", "noopener noreferrer"],
      [tavily.pricingUrl, "noopener noreferrer"],
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "See OpenAI's prices (opens in new tab)",
      "See Tavily's prices (opens in new tab)",
    ]);
  });

  it("changes the source at once and says that it is saved", async () => {
    await show();
    await user.click(radio(OWN));

    expect(sent("settings.set-search-source")).toEqual([
      { v: 1, type: "settings.set-search-source", source: "native" },
    ]);
    settings = { ...settings, searchSource: "native" };
    await signal();
    expect(isChosen(OWN)).toBe(true);
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.getByText("Saved.").getAttribute("role")).toBe("status");
  });

  it("says so if the source could not be changed, and still shows the one in use", async () => {
    answers["settings.set-search-source"] = () => failed({ code: "E9", reason: "internal" });
    await show();
    await user.click(radio(OWN));

    expect(screen.getByRole("alert").textContent).toBe("Luddy could not change this. Try again.");
    expect(isChosen(NONE)).toBe(true);
  });

  it.each([["gemini"], ["ollama"], ["compatible"], [null]])(
    "keeps the own search of %s within reach, with the reason why it cannot be chosen",
    async (activeProvider) => {
      settings = { ...settings, activeProvider, searchSource: "native" };
      await show();

      const own = radio(OWN);
      expect(own.getAttribute("aria-disabled")).toBe("true");
      expect(document.getElementById(own.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
        "Only OpenAI and Anthropic include search in Luddy.",
      );
      own.focus();
      expect(document.activeElement).toBe(own);
      await user.click(own);
      expect(sent("settings.set-search-source")).toEqual([]);
      // What is stored cannot be used, so it counts as none.
      expect(isChosen(NONE)).toBe(true);
      expect(screen.getByText(EMPTY)).toBeTruthy();
    },
  );
});

describe("the key of a search service", () => {
  it("shows the form for its key and keeps the source until a test has worked", async () => {
    settings = { ...settings, searchSource: "native" };
    await show();
    expect(screen.queryByLabelText("API key", { selector: "input" })).toBeNull();
    await user.click(radio(SERVICE));

    expect(screen.getByRole("heading", { level: 2, name: "Tavily key" })).toBeTruthy();
    expect(keyField().getAttribute("type")).toBe("password");
    expect(screen.getAllByRole("radio").slice(3)).toHaveLength(2);
    expect(sent("settings.set-search-source")).toEqual([]);
    expect(
      screen.getByText("Luddy goes on with the source that it had until a test works."),
    ).toBeTruthy();
  });

  it("asks for access in the click, saves the key for the service's address and tests it", async () => {
    await show();
    await enterKey();

    const steps = asked.slice(asked.findIndex((one) => "origins" in one));
    expect(steps[0]).toEqual({ origins: ["https://api.tavily.com/*"] });
    expect(steps[1]).toEqual({
      ...{ v: 1, type: "secret.set", id: "search:tavily", value: KEY, keyMode: "stored" },
      baseUrl: "https://api.tavily.com",
    });
    expect(steps[2]).toMatchObject({
      ...{ kind: "test", target: "tavily", destinationId: "search-tavily" },
    });
    expect(screen.getByText("Testing Tavily").getAttribute("role")).toBe("status");
    expect(document.activeElement?.textContent).toBe("Cancel");
    // The key is with the worker now, so the screen forgets it.
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it("says that the service is in use after a test that worked", async () => {
    await show();
    await enterKey();
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    await answerJob({ type: "result", result: { kind: "test", target: "tavily" } });
    await signal();

    expect(screen.getByText("Connected. Research now searches with Tavily.")).toBeTruthy();
    expect(isChosen(SERVICE)).toBe(true);
    expect(sent("settings.set-search-source")).toEqual([]);
  });

  it.each([
    ["E1", "Tavily did not accept your key. It may be mistyped, expired or removed.", "Check key"],
    [
      "E3",
      "Your Tavily account has reached its limit or has no credit left. Check it on Tavily's site.",
      "Try again",
    ],
    [
      "E4",
      "Tavily took too long to answer. Nothing was changed. Trying again may cost money.",
      "Try again",
    ],
    ["E5", "This computer is offline. Your text is still here.", "Try again"],
  ] as const)(
    "names the service in %s and leaves the source as it was",
    async (code, words, way) => {
      settings = { ...settings, searchSource: "native" };
      await show();
      await enterKey();
      // The time limit of a job does not know whom it was for.
      await answerJob({ type: "error", error: { code, reason: "made_up" } });

      expect(within(screen.getByRole("alert")).getByText(words)).toBeTruthy();
      expect(screen.queryByText(/openai (did|took)/i)).toBeNull();
      expect(sent("settings.set-search-source")).toEqual([]);
      settings = { ...settings, triedSearchSecrets: [secret({ last4: "1234" })] };
      await signal();
      await press(way);
      if (code === "E1") expect(document.activeElement).toBe(keyField());
      else await waitFor(() => expect(jobs()).toHaveLength(2));
    },
  );

  it("asks for a key if there is none", async () => {
    await show();
    await user.click(radio(SERVICE));
    await press("Save and test");

    expect(screen.getByText("Enter your API key.")).toBeTruthy();
    expect(document.activeElement).toBe(keyField());
    expect(asked.some((one) => "origins" in one)).toBe(false);
  });

  it("sends nothing if Chrome gives no access", async () => {
    request.mockResolvedValue(false);
    await show();
    await user.click(radio(SERVICE));
    await user.type(keyField(), KEY);
    await press("Save and test");

    expect(
      await screen.findByText("Chrome has not given Luddy access to api.tavily.com."),
    ).toBeTruthy();
    expect(sent("secret.set")).toEqual([]);
    expect(jobs()).toEqual([]);
  });

  it("can be cancelled", async () => {
    await show();
    await enterKey();
    await press("Cancel");

    expect(ports.at(-1)?.screen.disconnect).toHaveBeenCalled();
    expect(
      screen.getByText("Cancelled. The provider may still charge for work already done."),
    ).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Save and test");
  });

  it("says how the key is kept, and tests a saved one without asking for it again", async () => {
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    await show();

    expect(
      screen.getByText("A key that ends in 4F2A is saved. Enter another one to replace it."),
    ).toBeTruthy();
    await press("Save and test");
    await waitFor(() => expect(jobs()).toHaveLength(1));
    expect(sent("secret.set")).toEqual([]);
  });

  it.each([
    ["gone", "Enter your key again. You chose not to store it."],
    ["damaged", "This key is damaged and cannot be read. Delete it and add it again."],
  ])("says what to do about a key that is %s", async (status, words) => {
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret({ status })] };
    await show();

    expect(screen.getByText(words)).toBeTruthy();
    await press("Save and test");
    expect(screen.getByText("Enter your API key.")).toBeTruthy();
  });

  it("keeps it only until Chrome closes if the user wants that", async () => {
    await show();
    await user.click(radio(SERVICE));
    await user.click(radio("Forget when Chrome closes"));
    await user.type(keyField(), KEY);
    await press("Save and test");

    await waitFor(() => expect(sent("secret.set")).toHaveLength(1));
    expect(sent("secret.set")[0]).toMatchObject({ keyMode: "session" });
  });

  it("removes it after a question, and says that no source is left", async () => {
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    await show();
    await press("Remove key");
    const dialog = screen.getByRole("alertdialog", { name: "Remove the Tavily key?" });
    expect(sent("secret.delete")).toEqual([]);
    answers["secret.delete"] = () => {
      settings = { ...settings, searchSource: "none", searchSecrets: [] };
      return ok();
    };
    await user.click(within(dialog).getByRole("button", { name: "Remove Tavily key" }));
    await signal();

    expect(sent("secret.delete")).toEqual([{ v: 1, type: "secret.delete", id: "search:tavily" }]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(isChosen(NONE)).toBe(true);
    expect(screen.getByText(EMPTY)).toBeTruthy();
    // The button that opened the question is gone.
    expect(document.activeElement).toBe(radio(NONE));
  });

  it("keeps the question open if the key could not be removed", async () => {
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    answers["secret.delete"] = () => failed({ code: "E9", reason: "internal" });
    await show();
    await press("Remove key");
    await user.click(screen.getByRole("button", { name: "Remove Tavily key" }));

    expect(within(screen.getByRole("alertdialog")).getByRole("alert").textContent).toBe(
      "Luddy could not remove everything. Try again.",
    );
  });

  it("offers access again if it was taken back", async () => {
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    denied = ["https://api.tavily.com/*"];
    await show();

    expect(
      await screen.findByText("Chrome has not given Luddy access to api.tavily.com."),
    ).toBeTruthy();
    denied = [];
    await press("Allow access");
    expect(asked.find((one) => "origins" in one)).toEqual({
      origins: ["https://api.tavily.com/*"],
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Allow access" })).toBeNull());
  });
});

describe("the services of a build", () => {
  it("has two options and no key form without a service (AC-030a)", async () => {
    build.services = [];
    settings = { ...settings, searchSource: "tavily", searchSecrets: [secret()] };
    await show();

    expect(screen.getAllByRole("radio").map((one) => one.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
    ]);
    expect(screen.queryByLabelText("API key", { selector: "input" })).toBeNull();
    expect(document.body.textContent).not.toMatch(/tavily/i);
  });

  it("takes every word about a service from its description (AC-030e)", async () => {
    const other = { ...tavily, id: "other", label: "Another Search", dataNotice: "It keeps all." };
    build.services = [other, tavily];
    await show();
    await user.click(radio("Another Search, with your own key"));

    expect(screen.getByRole("heading", { name: "Another Search key" })).toBeTruthy();
    await user.type(keyField(), KEY);
    await press("Save and test");
    await waitFor(() => expect(jobs()).toHaveLength(1));
    expect(jobs()[0]).toMatchObject({ target: "other", destinationId: "search-other" });
    expect(screen.getByText("Testing Another Search")).toBeTruthy();
  });
});

describe("while the settings are not known", () => {
  it("says that they could not be read, and tries again", async () => {
    answers["settings.get"] = () => failed({ code: "E9", reason: "settings_unreadable" });
    await show();

    expect(screen.getByText("Luddy could not read its settings.")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    answers["settings.get"] = () => ok(settings);
    await press("Try again");
    expect(await screen.findByRole("radio", { name: NONE })).toBeTruthy();
  });

  it("opens the first step if the user has not agreed", async () => {
    answers["secret.set"] = () => failed({ code: "policy", reason: "consent_missing" });
    await show();
    await user.click(radio(SERVICE));
    await user.type(keyField(), KEY);
    await press("Save and test");

    await waitFor(() => expect(window.location.hash).toBe("#/consent"));
  });
});
