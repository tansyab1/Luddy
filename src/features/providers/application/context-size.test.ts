import { beforeEach, describe, expect, it, vi } from "vitest";
import { createContextSize } from "./context-size";

const ask = vi.fn(() => Promise.resolve(4_096));
const contextSizeOf = createContextSize(ask);
const { signal } = new AbortController();
const place = (providerType: string, baseUrl: string) =>
  ({ providerType, model: "model-a", baseUrl, signal }) as Parameters<typeof contextSizeOf>[0];

beforeEach(() => ask.mockClear());

describe("how much context a model has", () => {
  it("Ollama says it, for its own address and model", async () => {
    expect(await contextSizeOf(place("ollama", "http://localhost:11434"))).toBe(4_096);
    expect(ask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ model: "model-a", baseUrl: "http://localhost:11434", signal }),
    );
  });

  it("another server on this computer is assumed to have 8,192 tokens (RS-04)", async () => {
    for (const address of ["http://localhost:1234/v1", "http://127.0.0.1:1234"]) {
      expect(await contextSizeOf(place("compatible", address))).toBe(8_192);
    }
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([
    ["openai", "https://api.openai.com"],
    ["anthropic", "https://api.anthropic.com"],
    ["gemini", "https://generativelanguage.googleapis.com"],
    ["compatible", "https://models.invalid/v1"],
  ])("%s at %s has room for all that Luddy sends", async (provider, address) => {
    expect(await contextSizeOf(place(provider, address))).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
