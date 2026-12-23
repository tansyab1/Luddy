import { describe, expect, it } from "vitest";
import { assertNever } from "./assert-never";

type Surface = "panel" | "page";

function describeSurface(surface: Surface): string {
  switch (surface) {
    case "panel":
      return "side panel";
    case "page":
      return "page card";
    default:
      return assertNever(surface);
  }
}

describe("assertNever", () => {
  it("is not reached when every value is handled", () => {
    expect(describeSurface("panel")).toBe("side panel");
    expect(describeSurface("page")).toBe("page card");
  });

  it("throws and names a value that no case handles", () => {
    const unknownSurface = "popup" as Surface;

    expect(() => describeSurface(unknownSurface)).toThrow('Unhandled value: "popup"');
  });
});
