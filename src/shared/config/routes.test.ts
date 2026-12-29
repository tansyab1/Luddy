import { describe, expect, it } from "vitest";
import type { PublicState } from "@/shared/messaging/contracts";
import { firstRoute, hrefOf, readRoute } from "./routes";

describe("readRoute", () => {
  it.each([
    ["#/consent", { name: "consent" }],
    ["#/finish", { name: "finish" }],
    ["#/data", { name: "data" }],
    ["#/providers", { name: "providers" }],
    ["#/providers/ollama", { name: "providers", provider: "ollama" }],
  ])("%s", (hash, route) => {
    expect(readRoute(hash)).toEqual(route);
  });

  it.each([
    "",
    "#",
    "#/",
    "#/nowhere",
    "#/toString",
    "#/providers/nobody",
    "#/consent/more",
    "#consent",
  ])("%j is unknown", (hash) => {
    expect(readRoute(hash)).toBeNull();
  });

  it("reads what hrefOf writes", () => {
    expect(readRoute(hrefOf("mode"))).toEqual({ name: "mode" });
    expect(readRoute(hrefOf("providers", "gemini"))).toEqual({
      name: "providers",
      provider: "gemini",
    });
  });
});

describe("firstRoute", () => {
  const done = { consent: "given", mode: "side-panel", destination: {} } as unknown as PublicState;

  it.each([
    ["no consent", { consent: "missing" }, "consent"],
    ["an outdated consent", { consent: "outdated" }, "consent"],
    ["no mode", { mode: null }, "mode"],
    ["no AI", { destination: null }, "connect"],
    ["everything", {}, "providers"],
  ] as const)("%s: %s", (_name, change, route) => {
    expect(firstRoute({ ...done, ...change })).toBe(route);
  });
});
