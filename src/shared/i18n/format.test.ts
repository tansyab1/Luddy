import { describe, expect, it } from "vitest";
import { countOf, formatDateTime, formatFullDate, formatNumber } from "./format";

describe("formatFullDate", () => {
  it.each([
    ["en-GB", "12 March 2026"],
    ["en-US", "March 12, 2026"],
    ["de-DE", "12. März 2026"],
  ])("writes the date in full for %s", (locale, expected) => {
    expect(formatFullDate("2026-03-12", locale)).toBe(expected);
  });

  it("keeps the day of a date without a time in every time zone", () => {
    const before = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      expect(formatFullDate("2026-03-12", "en-GB")).toBe("12 March 2026");
    } finally {
      process.env.TZ = before;
    }
  });
});

describe("formatDateTime", () => {
  it("writes a moment with its time", () => {
    const text = formatDateTime("2026-03-12T10:05:00.000Z", "en-GB", "UTC");

    expect(text).toContain("12 March 2026");
    expect(text).toContain("10:05");
  });
});

describe("numbers", () => {
  it.each([
    ["en-GB", "12,000"],
    ["de-DE", "12.000"],
  ])("groups digits for %s", (locale, expected) => {
    expect(formatNumber(12_000, locale)).toBe(expected);
  });

  it.each([
    [0, "0 claims"],
    [1, "1 claim"],
    [5, "5 claims"],
  ])("counts %i", (count, expected) => {
    expect(countOf(count, { one: "claim", other: "claims" }, "en-GB")).toBe(expected);
  });
});
