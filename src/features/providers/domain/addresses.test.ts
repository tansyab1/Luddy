import { describe, expect, it } from "vitest";
import { addressProblem, isOnThisComputer, providerAddress } from "./addresses";

it.each([
  ["openai", "https://api.openai.com", "https://api.openai.com"],
  ["openai", "https://api.openai.com.a.invalid", undefined],
  ["anthropic", "https://api.anthropic.com", "https://api.anthropic.com"],
  ["anthropic", "https://api.openai.com", undefined],
  [
    "gemini",
    "https://generativelanguage.googleapis.com",
    "https://generativelanguage.googleapis.com",
  ],
  ["gemini", "https://api.openai.com", undefined],
  ["compatible", "https://a.invalid/v1", "https://a.invalid"],
  ["compatible", "http://a.invalid", undefined],
  ["compatible", "http://localhost:1234", "http://localhost:1234"],
] as const)("%s at %s: %s", (provider, address, origin) => {
  expect(providerAddress(provider, address)?.origin).toBe(origin);
});

describe("what is wrong with an address", () => {
  it.each([
    ["", "incomplete"],
    ["localhost:11434", "incomplete"],
    ["api.example.com/v1", "incomplete"],
    ["ftp://a.invalid", "incomplete"],
    ["javascript:alert(1)", "incomplete"],
    ["chrome-extension://a/b", "incomplete"],
    ["https://", "incomplete"],
    ["http://example.com", "needs-https"],
    ["http://192.168.1.5:11434", "needs-https"],
    ["http://localhost.example.com", "needs-https"],
    ["http://0.0.0.0:11434", "needs-https"],
    ["http://[::1]:11434", "needs-https"],
    ["https://user@host.invalid", "extras"],
    ["https://user:pass@host.invalid", "extras"],
    ["http://localhost@a.invalid", "needs-https"],
    ["https://a.invalid/v1#part", "extras"],
    ["https://a.invalid/v1#", "extras"],
    ["https://www.linkedin.com/v1", "linkedin"],
    ["https://linkedin.com.", "linkedin"],
    ["http://www.linkedin.com", "linkedin"],
    [`https://a.invalid/${"x".repeat(2_048)}`, "incomplete"],
    ["https://a.invalid/v1", null],
    ["https://notlinkedin.com", null],
    ["http://localhost:1234/v1", null],
    ["http://127.0.0.1:11434", null],
  ])("%s: %s", (address, problem) => {
    expect(addressProblem(address)).toBe(problem);
  });

  it("agrees with the rules that the worker uses", () => {
    for (const address of ["http://a.invalid", "https://a.invalid", "https://u@a.invalid"]) {
      expect(addressProblem(address) === null).toBe(
        providerAddress("compatible", address) !== null,
      );
    }
  });
});

describe("whether an address is on this computer", () => {
  it.each([
    ["http://localhost:1234", true],
    ["http://127.0.0.1", true],
    ["https://a.invalid", false],
    ["nonsense", false],
  ])("%s: %s", (address, isHere) => {
    expect(isOnThisComputer(address)).toBe(isHere);
  });
});
