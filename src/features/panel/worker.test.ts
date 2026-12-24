import { beforeEach, describe, expect, it, vi } from "vitest";
import { draftBudget } from "@/features/drafting/domain/draft-budget";
import { MESSAGES, type VoiceProfile } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ReadResult } from "@/shared/storage/records";
import { panelWorker } from "./worker";

// As in a release: no search service is part of it.
vi.mock("@/features/research/domain/search-service", async (importActual) => ({
  ...(await importActual<object>()),
  SERVICE_DESCRIPTIONS: [],
}));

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
  const getVoice = vi.fn<() => Promise<ReadResult<VoiceProfile>>>();
  beforeEach(() => void getVoice.mockReset().mockResolvedValue({ status: "missing" }));

  it("tells how much room the writing samples need, and nothing that stands in them", async () => {
    const samples = ["Marker sample", 'With "marks"\nand ü'];
    const voice = { tone: "warm", expertise: "Marker", language: null, avoidPhrases: [], samples };
    getVoice.mockResolvedValue({ status: "ok", value: voice as VoiceProfile });
    const answer = await stateWith({ status: "ok", value: settings });
    expect(answer?.sampleBytes).toEqual([15, 24]);
    expect(JSON.stringify(answer)).not.toMatch(/marker|warm/i);
    getVoice.mockRejectedValue(new Error("storage"));
    expect(await stateWith({ status: "ok", value: settings })).toMatchObject({ sampleBytes: [] });
  });

  it("without consent the voice is not even opened", async () => {
    expect(await stateWith({ status: "ok", value: settings }, "missing")).toMatchObject({
      sampleBytes: [],
    });
    expect(getVoice).not.toHaveBeenCalled();
  });

  const settings = {
    mode: "in-page",
    activeProvider: "openai",
    searchSource: "native",
    searchNoticeAcceptedFor: null,
  };
  const config = { type: "openai", model: "model-a", baseUrl: "https://api.openai.com" };
  const stateWith = (stored: object, consent = "given", provider: object = config) => {
    const state = {
      consentStatus: () => Promise.resolve(consent),
      readSettings: () => Promise.resolve(stored),
      readProvider: () => Promise.resolve({ status: "ok", value: provider }),
    };
    const vault = { getVoice };
    const { "state.get": get } = panelWorker({ state, vault } as unknown as WorkerServices);
    return get?.({ from: "app", message: { v: 1, type: "state.get" } });
  };

  it.each([
    // Where the model runs, and how much it can take.
    ["given", "device", 2],
    ["missing", "unknown", 0],
  ])("with consent %s, a model of Ollama is '%s'", async (consent, icon, requests) => {
    const fetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ models: [{ name: "model-a" }] }))),
    );
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("chrome", { permissions: { contains: () => Promise.resolve(true) } });
    const ollama = { type: "ollama", model: "model-a", baseUrl: "http://localhost:11434" };
    const stored = { status: "ok", value: { ...settings, activeProvider: "ollama" } };

    expect(await stateWith(stored, consent, ollama)).toMatchObject({ destination: { icon } });
    expect(fetch).toHaveBeenCalledTimes(requests);
    vi.unstubAllGlobals();
  });

  it.each([
    ["says 4,096 tokens", { "a.context_length": 4_096, "general.architecture": "a" }, 4_096],
    ["does not say it", {}, 8_192],
    ["does not answer", null, 8_192],
  ])("the budget of a model that %s", async (_name, info, tokens) => {
    vi.stubGlobal("fetch", (address: string) => {
      const isList = String(address).endsWith("/api/tags");
      if (!isList && !info) return Promise.reject(new Error("offline"));
      const body = isList ? { models: [{ name: "model-a" }] } : { model_info: info };
      return Promise.resolve(new Response(JSON.stringify(body)));
    });
    vi.stubGlobal("chrome", { permissions: { contains: () => Promise.resolve(true) } });
    const ollama = { type: "ollama", model: "model-a", baseUrl: "http://localhost:11434" };
    const stored = { status: "ok", value: { ...settings, activeProvider: "ollama" } };

    expect(await stateWith(stored, "given", ollama)).toMatchObject({
      textBudget: draftBudget(tokens),
    });
    vi.unstubAllGlobals();
  });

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
      textBudget: { maxChars: 12_000, maxBytes: null },
      search: { source: "native", service: "openai", label: "OpenAI", needsNotice: true },
    });
    expect(MESSAGES["state.get"].response.safeParse(answer).success).toBe(true);
  });

  it.each([
    ["openai", false],
    ["anthropic", true],
  ])("a notice that was accepted for %s is needed again: %s", async (service, needsNotice) => {
    const value = { ...settings, searchNoticeAcceptedFor: service };

    expect(await stateWith({ status: "ok", value })).toMatchObject({ search: { needsNotice } });
  });

  it("a search service that this build cannot use counts as none", async () => {
    const value = { ...settings, searchSource: "tavily" };

    expect(await stateWith({ status: "ok", value })).toMatchObject({
      search: { source: "none", service: null, label: null, needsNotice: false },
    });
  });

  it("a new installation has nothing set up", async () => {
    expect(await stateWith({ status: "missing" }, "missing")).toEqual({
      consent: "missing",
      mode: null,
      page: "unknown",
      destination: null,
      ...{ textBudget: null, sampleBytes: [] },
      search: { source: "none", service: null, label: null, needsNotice: false },
    });
  });

  it("damaged settings are an error, not a new installation", async () => {
    await expect(stateWith({ status: "unreadable" })).rejects.toMatchObject({
      error: { code: "E9", reason: "settings_unreadable" },
    });
  });

  it("says apart if the user has not agreed either, or if nobody can tell", async () => {
    await expect(stateWith({ status: "unreadable" }, "missing")).rejects.toMatchObject({
      error: { code: "E9", reason: "settings_and_consent_unreadable" },
    });
  });
});

describe("workspace.get", () => {
  const readWorkspace = vi.fn();
  const readIncoming = vi.fn(() => Promise.resolve<unknown>(null));
  const getWorkspace = () => {
    const services = { session: { readWorkspace, readIncoming } } as unknown as WorkerServices;
    const message = { v: 1, type: "workspace.get", tabId: 7 } as const;
    return panelWorker(services)["workspace.get"]?.({ from: "panel", message });
  };

  it.each([
    ["the work of that tab", { status: "ok", value: "a workspace" }, "a workspace"],
    ["null for a tab without any", { status: "missing" }, null],
  ])("gives %s", async (_name, stored, workspace) => {
    readWorkspace.mockResolvedValue(stored);

    expect(await getWorkspace()).toEqual({ workspace, incoming: null });
    expect(readWorkspace).toHaveBeenLastCalledWith(7);
  });

  it("gives the text that waits, beside the work", async () => {
    readWorkspace.mockResolvedValue({ status: "missing" });
    readIncoming.mockResolvedValueOnce("a text");

    expect(await getWorkspace()).toEqual({ workspace: null, incoming: "a text" });
    expect(readIncoming).toHaveBeenLastCalledWith(7);
  });

  it("fails if it cannot be read", async () => {
    readWorkspace.mockResolvedValue({ status: "unreadable" });

    await expect(getWorkspace()).rejects.toMatchObject({
      error: { code: "E9", reason: "workspace_unreadable" },
    });
  });
});
