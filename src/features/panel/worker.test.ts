import { describe, expect, it, vi } from "vitest";
import { MESSAGES } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ReadResult } from "@/shared/storage/records";
import { panelWorker } from "./worker";

type Stored = Readonly<{ settings: ReadResult<never>; consent: ReadResult<never> }>;
const NOTHING: Stored = { settings: { status: "missing" }, consent: { status: "missing" } };

const ask = ({ settings, consent }: Stored) => {
  vi.stubGlobal("chrome", { runtime: { getManifest: () => ({ version: "1.2.3" }) } });
  const state = {
    readSettings: () => Promise.resolve(settings),
    readConsent: () => Promise.resolve(consent),
  };
  const { "worker.health": health } = panelWorker({ state } as unknown as WorkerServices);
  return health?.({ from: "app", message: { v: 1, type: "worker.health" } });
};

describe("worker.health", () => {
  it("gives the version and the parts of this build", async () => {
    const health = await ask(NOTHING);

    expect(health).toEqual({
      version: "1.2.3",
      parts: { searchServices: ["tavily"], gemini: true, inPage: true },
      storage: "ok",
    });
    expect(MESSAGES["worker.health"].response.safeParse(health).success).toBe(true);
  });

  it.each(["settings", "consent"])("says that the %s cannot be read", async (damaged) => {
    const health = await ask({ ...NOTHING, [damaged]: { status: "unreadable" } });

    expect(health).toMatchObject({ storage: "unreadable" });
  });
});

describe("state.get", () => {
  const settings = {
    mode: "in-page",
    activeProvider: "openai",
    searchSource: "native",
    searchNoticeAcceptedFor: null,
  };
  const config = { type: "openai", model: "model-a", baseUrl: "https://api.openai.com" };
  const stateWith = (stored: object, consent = "given") => {
    const state = {
      consentStatus: () => Promise.resolve(consent),
      readSettings: () => Promise.resolve(stored),
      readProvider: () => Promise.resolve({ status: "ok", value: config }),
    };
    const { "state.get": get } = panelWorker({ state } as unknown as WorkerServices);
    return get?.({ from: "app", message: { v: 1, type: "state.get" } });
  };

  it("says what is set up, in the words of the destination line", async () => {
    const answer = await stateWith({ status: "ok", value: settings });

    expect(answer).toMatchObject({
      consent: "given",
      mode: "in-page",
      page: "unknown",
      destination: {
        providerLabel: "OpenAI",
        researchText: "Sends to OpenAI, model-a, including its web search.",
      },
      textBudget: null,
      search: { source: "native", label: "OpenAI", needsNotice: true },
    });
    expect(MESSAGES["state.get"].response.safeParse(answer).success).toBe(true);
  });

  it("the notice is needed only until it was accepted for this source", async () => {
    const value = { ...settings, searchNoticeAcceptedFor: "native" };

    expect(await stateWith({ status: "ok", value })).toMatchObject({
      search: { needsNotice: false },
    });
  });

  it("a search service that this build cannot use counts as none", async () => {
    const value = { ...settings, searchSource: "tavily" };

    expect(await stateWith({ status: "ok", value })).toMatchObject({
      search: { source: "none", label: null, needsNotice: false },
    });
  });

  it("a new installation has nothing set up", async () => {
    expect(await stateWith({ status: "missing" }, "missing")).toEqual({
      consent: "missing",
      mode: null,
      page: "unknown",
      destination: null,
      textBudget: null,
      search: { source: "none", label: null, needsNotice: false },
    });
  });

  it("damaged settings are an error, not a new installation", async () => {
    await expect(stateWith({ status: "unreadable" })).rejects.toMatchObject({
      error: { code: "E9", reason: "settings_unreadable" },
    });
  });
});

describe("workspace.get", () => {
  const readWorkspace = vi.fn();
  const getWorkspace = () => {
    const services = { session: { readWorkspace } } as unknown as WorkerServices;
    const message = { v: 1, type: "workspace.get", tabId: 7 } as const;
    return panelWorker(services)["workspace.get"]?.({ from: "panel", message });
  };

  it.each([
    ["the work of that tab", { status: "ok", value: "a workspace" }, "a workspace"],
    ["null for a tab without any", { status: "missing" }, null],
  ])("gives %s", async (_name, stored, workspace) => {
    readWorkspace.mockResolvedValue(stored);

    expect(await getWorkspace()).toEqual({ workspace });
    expect(readWorkspace).toHaveBeenLastCalledWith(7);
  });

  it("fails if it cannot be read", async () => {
    readWorkspace.mockResolvedValue({ status: "unreadable" });

    await expect(getWorkspace()).rejects.toMatchObject({
      error: { code: "E9", reason: "workspace_unreadable" },
    });
  });
});
