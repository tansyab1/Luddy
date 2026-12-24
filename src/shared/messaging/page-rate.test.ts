import { describe, expect, it } from "vitest";
import { createPageRate, PAGE_MESSAGES_PER_MINUTE, TAB_MESSAGES_PER_MINUTE } from "./page-rate";

const MINUTE = 60_000;
const setUp = () => {
  let now = 1_000;
  const take = createPageRate(() => now);
  const flood = (tabId: number, count: number) =>
    Array.from({ length: count }, () => take(tabId)).filter(Boolean).length;
  return { flood, pass: (ms: number) => (now += ms) };
};

describe("how often LinkedIn's page can ask", () => {
  it("each tab has its own limit", () => {
    const { flood } = setUp();
    expect(flood(1, TAB_MESSAGES_PER_MINUTE + 50)).toBe(TAB_MESSAGES_PER_MINUTE);
    expect(flood(2, 1)).toBe(1);
  });

  it("all tabs together have one too", () => {
    const { flood } = setUp();
    const tabs = Array.from({ length: 20 }, (_, tab) => flood(tab, TAB_MESSAGES_PER_MINUTE));
    expect(tabs.reduce((sum, count) => sum + count)).toBe(PAGE_MESSAGES_PER_MINUTE);
  });

  it("starts again after a minute, also if the clock was set back", () => {
    const { flood, pass } = setUp();
    flood(1, TAB_MESSAGES_PER_MINUTE);
    pass(MINUTE - 1);
    expect(flood(1, 1)).toBe(0);
    pass(1);
    expect(flood(1, TAB_MESSAGES_PER_MINUTE)).toBe(TAB_MESSAGES_PER_MINUTE);
    pass(-10 * MINUTE);
    expect(flood(1, 1)).toBe(1);
  });
});
