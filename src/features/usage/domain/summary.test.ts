import { describe, expect, it } from "vitest";
import { summaryOf } from "./summary";

type Counts = Parameters<typeof summaryOf>[0]["usage"];
const count = (change: Partial<Counts[number]> = {}): Counts[number] => ({
  ...{ date: "2026-12-23", event: "suggestions_shown", providerType: "openai" },
  ...{ outcome: "completed", count: 3 },
  ...change,
});
const installed = count({ event: "installed", providerType: null, count: 1 });
const of = (usage: Counts, activatedWithin24h: "yes" | "no" | "unset" = "yes") =>
  summaryOf({ usage, activatedWithin24h });
const read = (text: string | null) =>
  JSON.parse(text ?? "null") as { activated_within_24h: string; counts: object[] };

describe("the usage summary (AC-026)", () => {
  it("holds the flag and one line for each count, and is valid JSON", () => {
    const text = of([count(), count({ event: "draft_copied", providerType: null, count: 1 })]);
    expect(read(text)).toEqual({
      activated_within_24h: "yes",
      counts: [
        {
          ...{ date: "2026-12-23", event: "draft_copied", provider: null },
          ...{ outcome: "completed", count: 1 },
        },
        {
          ...{ date: "2026-12-23", event: "suggestions_shown", provider: "openai" },
          ...{ outcome: "completed", count: 3 },
        },
      ],
    });
    expect(text?.split("\n")).toHaveLength(8);
    expect(text?.endsWith("}\n")).toBe(true);
  });

  it("goes by date, whatever the order in the store", () => {
    const days = ["2026-12-24", "2026-12-22", "2026-12-23"].map((date) => count({ date }));
    expect(read(of(days)).counts.map((one) => (one as { date: string }).date)).toEqual([
      ...["2026-12-22", "2026-12-23", "2026-12-24"],
    ]);
  });

  it("leaves out the installation, whose date would be the install date (RS-14)", () => {
    const text = of([{ ...installed, date: "2026-12-01" }, count()]);
    expect(text).not.toContain("installed");
    expect(text).not.toContain("2026-12-01");
  });

  it("is nothing without usage, and the installation alone is no usage (AC-026c)", () => {
    expect(of([])).toBeNull();
    expect(of([installed])).toBeNull();
    expect(of([installed], "no")).toBeNull();
  });

  it.each(["yes", "no", "unset"] as const)("gives the flag as it is stored: %s", (flag) => {
    expect(read(of([count()], flag)).activated_within_24h).toBe(flag);
  });

  it("keeps the outcomes that Luddy knows, and no other word (AC-026b)", () => {
    const outcomes = ["cancelled", "e1", "e14", "notice_needed", "markerword"];
    const text = of(outcomes.map((outcome) => count({ event: "request_failed", outcome })));
    for (const known of outcomes.slice(0, -1)) expect(text).toContain(`"outcome": "${known}"`);
    expect(text).not.toContain("markerword");
    expect(text).toContain('"outcome": "other"');
  });

  it("takes no field that it does not name, such as the install time", () => {
    const usage = [{ ...count(), note: "markernote" }];
    const data = { usage, activatedWithin24h: "yes", installedAt: "markertime" } as const;
    expect(summaryOf(data)).not.toContain("marker");
  });
});
