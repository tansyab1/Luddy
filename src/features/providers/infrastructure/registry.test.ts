import { describe, expect, it, vi } from "vitest";
import { createProviders, PROVIDERS_IN_BUILD } from "./registry";

const deps = { fetch: vi.fn(), hasAccess: vi.fn(), isOnline: vi.fn() };
const provider = {
  capabilities: { nativeSearch: false, jsonMode: "prompt" },
  generate: vi.fn(),
  test: vi.fn(),
} as const;

describe("createProviders", () => {
  it("has the adapters that are written", () => {
    expect([...createProviders(deps).keys()]).toEqual(["openai"]);
    expect(PROVIDERS_IN_BUILD).toEqual(["openai"]);
  });

  it("skips a stub, and a part that this build leaves out", () => {
    const factories = {
      openai: () => provider,
      anthropic: null,
      gemini: null,
      compatible: () => provider,
      ollama: null,
    };

    expect([...createProviders(deps, factories)]).toEqual([
      ["openai", provider],
      ["compatible", provider],
    ]);
  });
});
