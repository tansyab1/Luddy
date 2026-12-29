import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins class names and leaves out what is off", () => {
    expect(cn("flex", false, null, undefined, ["p-2"])).toBe("flex p-2");
  });

  it.each([
    ["p-2", "p-4"],
    ["text-sm", "text-display"],
    ["font-medium", "font-regular"],
    ["leading-ui", "leading-body"],
    ["min-h-control-md", "min-h-control-lg"],
    ["size-control-sm", "size-verdict-icon-size"],
    ["shadow-card", "shadow-overlay"],
    ["duration-fast", "duration-slow"],
    ["ease-standard", "ease-out-expo"],
    ["bg-primary", "bg-info-subtle"],
    ["z-dropdown", "z-modal"],
    ["max-w-reading", "max-w-regular"],
  ])("keeps only the later of %s and %s", (earlier, later) => {
    expect(cn(earlier, later)).toBe(later);
  });

  it("does not take one of our sizes for a colour", () => {
    expect(cn("text-display", "text-foreground")).toBe("text-display text-foreground");
    expect(cn("border-hairline", "border-input")).toBe("border-hairline border-input");
    expect(cn("outline-focus", "outline-ring")).toBe("outline-focus outline-ring");
  });
});
