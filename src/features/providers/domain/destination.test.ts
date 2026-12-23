import { describe, expect, it } from "vitest";
import {
  describeDestination,
  type DestinationInput,
  ollamaModelFact,
  publicDestination,
} from "./destination";

const TAVILY = { id: "tavily", label: "Tavily" } as const;
const NO_CONFIRM = "Luddy cannot confirm that it stays on this device.";
const CLAIMS_ONLY = "No web search: claims only.";
const TO_TAVILY = "Search queries go to Tavily.";

const base: DestinationInput = {
  provider: "openai",
  model: "model-a",
  baseUrl: "https://api.openai.com",
  searchSource: "none",
  modelFact: "unknown",
  build: {
    providers: ["openai", "anthropic", "gemini", "compatible", "ollama"],
    searchServices: [TAVILY],
  },
};
const ollama = {
  provider: "ollama",
  baseUrl: "http://127.0.0.1:11434",
  modelFact: "local",
} as const;
const custom = { provider: "compatible", baseUrl: "https://models.example.invalid/v1" } as const;
const describeWith = (change: Partial<DestinationInput>) =>
  describeDestination({ ...base, ...change });

/** Line, change of the setup, text for drafts, text for research, icon for drafts and research. */
const LINES: readonly [string, Partial<DestinationInput>, string, string, string, string][] = [
  [
    "DL1",
    { provider: "anthropic", searchSource: "native" },
    "Sends to Anthropic, model-a.",
    "Sends to Anthropic, model-a, including its web search.",
    "cloud",
    "cloud",
  ],
  [
    "DL2",
    { provider: "gemini", searchSource: "tavily" },
    "Sends to Google Gemini, model-a.",
    `Sends to Google Gemini, model-a. ${TO_TAVILY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL3",
    {},
    "Sends to OpenAI, model-a.",
    `Sends to OpenAI, model-a. ${CLAIMS_ONLY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL4",
    ollama,
    "Stays on this device: Ollama, model-a.",
    `Stays on this device: Ollama, model-a. ${CLAIMS_ONLY}`,
    "device",
    "device",
  ],
  [
    "DL5",
    { ...ollama, searchSource: "tavily" },
    "Stays on this device: Ollama, model-a.",
    "Ollama, model-a, runs on this device. Search queries leave it and go to Tavily.",
    "device",
    "device,cloud",
  ],
  [
    "DL6",
    custom,
    "Sends to models.example.invalid, model-a.",
    `Sends to models.example.invalid, model-a. ${CLAIMS_ONLY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL7",
    { ...custom, searchSource: "tavily" },
    "Sends to models.example.invalid, model-a.",
    `Sends to models.example.invalid, model-a. ${TO_TAVILY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL9",
    { ...ollama, modelFact: "cloud" },
    "Leaves this device: sends to Ollama's cloud, model-a.",
    `Leaves this device: sends to Ollama's cloud, model-a. ${CLAIMS_ONLY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL10",
    { ...ollama, modelFact: "cloud", searchSource: "tavily" },
    "Leaves this device: sends to Ollama's cloud, model-a.",
    `Leaves this device: sends to Ollama's cloud, model-a. ${TO_TAVILY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL11",
    { ...ollama, baseUrl: "https://ollama.example.invalid" },
    "Sends to Ollama at ollama.example.invalid, model-a.",
    `Sends to Ollama at ollama.example.invalid, model-a. ${CLAIMS_ONLY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL11",
    { ...ollama, baseUrl: "https://ollama.example.invalid", searchSource: "tavily" },
    "Sends to Ollama at ollama.example.invalid, model-a.",
    `Sends to Ollama at ollama.example.invalid, model-a. ${TO_TAVILY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL12",
    { ...ollama, modelFact: "unknown" },
    `Sends to Ollama, model-a. ${NO_CONFIRM}`,
    `Sends to Ollama, model-a. ${NO_CONFIRM} ${CLAIMS_ONLY}`,
    "cloud",
    "cloud",
  ],
  [
    "DL12",
    { ...ollama, modelFact: "unknown", searchSource: "tavily" },
    `Sends to Ollama, model-a. ${NO_CONFIRM}`,
    `Sends to Ollama, model-a. ${NO_CONFIRM} ${TO_TAVILY}`,
    "cloud",
    "cloud",
  ],
];

describe("the destination line", () => {
  it.each(LINES)(
    "%s for %j",
    async (key, change, draftText, researchText, forDraft, forResearch) => {
      const line = await describeWith(change);

      expect(line).toMatchObject({
        key,
        isReady: true,
        draft: { text: draftText, icons: forDraft.split(",") },
        research: { text: researchText, icons: forResearch.split(",") },
      });
    },
  );

  it.each(["http://localhost:8080/v1", "http://127.0.0.1:8080/v1", "https://localhost:8080"])(
    "a custom endpoint on this computer is never called on this device: %s",
    async (baseUrl) => {
      // Even if somebody passes a fact that only Ollama can give.
      const line = await describeWith({ ...custom, baseUrl, modelFact: "local" });
      const { host } = new URL(baseUrl);

      expect(line).toMatchObject({
        key: "DL12",
        draft: { text: `Sends to ${host}, model-a. ${NO_CONFIRM}`, icons: ["cloud"] },
        research: { text: `Sends to ${host}, model-a. ${NO_CONFIRM} ${CLAIMS_ONLY}` },
      });
    },
  );

  it("says when no AI is connected", async () => {
    const line = await describeWith({ provider: null });
    const text = { text: "No AI connected. Nothing can be sent.", icons: ["unset"] };

    expect(line).toEqual({
      key: "DL13",
      isReady: false,
      missing: "provider",
      draft: text,
      research: text,
    });
  });

  it("says when no model is chosen", async () => {
    const line = await describeWith({ model: "" });
    const text = { text: "OpenAI: no model chosen. Nothing can be sent.", icons: ["unset"] };

    expect(line).toEqual({
      key: "DL13",
      isReady: false,
      missing: "model",
      draft: text,
      research: text,
    });
  });
});

describe("a stored choice that cannot be used counts as not set up", () => {
  it("a provider that this build does not have", async () => {
    const build = { ...base.build, providers: ["openai"] as const };

    expect(await describeWith({ provider: "gemini", build })).toMatchObject({
      isReady: false,
      missing: "provider",
    });
  });

  it.each(["", "no address", "http://elsewhere.invalid", "https://www.linkedin.com"])(
    "an endpoint that Luddy never sends to: %j",
    async (baseUrl) => {
      expect(await describeWith({ ...custom, baseUrl })).toMatchObject({ isReady: false });
    },
  );

  it("a search service that this build does not have", async () => {
    const build = { ...base.build, searchServices: [] };

    expect(await describeWith({ searchSource: "tavily", build })).toMatchObject({ key: "DL3" });
  });

  it("a search of its own that the provider does not have", async () => {
    expect(await describeWith({ provider: "gemini", searchSource: "native" })).toMatchObject({
      key: "DL3",
    });
  });

  it("the name of a search service comes from its description", async () => {
    const build = { ...base.build, searchServices: [{ id: "tavily", label: "Other" }] as const };
    const line = await describeWith({ searchSource: "tavily", build });

    expect(line.research.text).toContain("Search queries go to Other.");
  });
});

describe("destinationId", () => {
  const idOf = async (change: Partial<DestinationInput> = {}) => {
    const line = await describeWith(change);
    return line.isReady ? line.destinationId : null;
  };

  it("is the same for the same setup, and fits the contract", async () => {
    expect(await idOf()).toBe(await idOf());
    expect(await idOf()).toMatch(/^[\w-]{1,128}$/);
  });

  it("does not show the endpoint", async () => {
    expect(await idOf(custom)).not.toContain("models");
  });

  it.each<[string, Partial<DestinationInput>, Partial<DestinationInput>]>([
    ["provider", {}, { provider: "anthropic" }],
    ["model", {}, { model: "model-b" }],
    ["search source", {}, { searchSource: "native" }],
    ["search service", { searchSource: "native" }, { searchSource: "tavily" }],
    ["endpoint", custom, { ...custom, baseUrl: "https://other.example.invalid/v1" }],
    ["path of the endpoint", custom, { ...custom, baseUrl: "https://models.example.invalid/v2" }],
    ["port", ollama, { ...ollama, baseUrl: "http://127.0.0.1:11435" }],
    ["fact about the model", ollama, { ...ollama, modelFact: "cloud" }],
  ])("changes with the %s", async (_name, before, after) => {
    expect(await idOf(after)).not.toBe(await idOf(before));
  });

  it("does not mix up neighbouring fields", async () => {
    const one = await idOf({ ...custom, model: 'a","b' });
    expect(await idOf({ ...custom, model: "a" })).not.toBe(one);
  });
});

describe("publicDestination", () => {
  it.each([
    [{}, "cloud"],
    [ollama, "device"],
    [{ ...ollama, modelFact: "unknown" as const }, "unknown"],
  ])("gives screens what the contract allows: %j", async (change, icon) => {
    const line = await describeWith(change);

    expect(publicDestination(line)).toEqual({
      destinationId: expect.any(String) as string,
      providerLabel: "provider" in change ? "Ollama" : "OpenAI",
      model: "model-a",
      draftText: line.draft.text,
      researchText: line.research.text,
      icon,
    });
  });

  it("names a custom endpoint by its host", async () => {
    expect(publicDestination(await describeWith(custom))?.providerLabel).toBe(
      "models.example.invalid",
    );
  });

  it("is null if nothing can be sent", async () => {
    expect(publicDestination(await describeWith({ provider: null }))).toBeNull();
  });
});

describe("ollamaModelFact", () => {
  it.each([
    ["listed without a sign", { name: "llama:8b" }, "local"],
    ["with a remote host", { name: "llama:8b", remoteHost: "https://ollama.invalid" }, "cloud"],
    ["with a remote model", { name: "llama:8b", remoteModel: "llama" }, "cloud"],
    ["with the tag cloud", { name: "llama:cloud" }, "cloud"],
    ["with a tag that ends in -cloud", { name: "llama:120b-cloud" }, "cloud"],
    ["with cloud in its name only", { name: "cloud-llama:8b" }, "local"],
    ["without a tag", { name: "my-cloud" }, "local"],
  ])("a model %s", (_name, model, fact) => {
    expect(ollamaModelFact(model.name, [{ name: "other:1b" }, model])).toBe(fact);
  });

  it("a model that is not in the list is unknown, unless its tag says cloud", () => {
    expect(ollamaModelFact("llama:8b", [])).toBe("unknown");
    expect(ollamaModelFact("llama:8b", null)).toBe("unknown");
    expect(ollamaModelFact("llama:cloud", [])).toBe("cloud");
  });
});
