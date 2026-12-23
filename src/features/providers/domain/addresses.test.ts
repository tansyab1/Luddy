import { expect, it } from "vitest";
import { providerAddress } from "./addresses";

it.each([
  ["openai", "https://api.openai.com", "https://api.openai.com"],
  ["openai", "https://api.openai.com.a.invalid", undefined],
  ["compatible", "https://a.invalid/v1", "https://a.invalid"],
  ["compatible", "http://a.invalid", undefined],
  ["compatible", "http://localhost:1234", "http://localhost:1234"],
] as const)("%s at %s: %s", (provider, address, origin) => {
  expect(providerAddress(provider, address)?.origin).toBe(origin);
});
