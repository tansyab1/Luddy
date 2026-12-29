import { describe, expect, it, vi } from "vitest";
import { PROVIDER_TYPES } from "@/shared/messaging/errors";
import { createProviders, PROVIDERS_IN_BUILD } from "./registry";

const deps = { fetch: vi.fn(), hasAccess: vi.fn(), isOnline: vi.fn() };
const provider = {
  capabilities: { nativeSearch: false, jsonMode: "prompt" },
  generate: vi.fn(),
  test: vi.fn(),
} as const;

describe("createProviders", () => {
  it("has an adapter for every provider", () => {
    expect([...createProviders(deps).keys()]).toEqual(PROVIDERS_IN_BUILD);
    expect(PROVIDERS_IN_BUILD).toEqual(PROVIDER_TYPES);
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
