import { describe, expect, expectTypeOf, it } from "vitest";
import type { WorkerEvent } from "@/shared/messaging/worker-events";
import { type CountedEvent, countsOf, flagOf } from "./usage-rules";

const INSTALLED = "2026-12-23T10:00:00.000Z";
const finished = (change: Partial<Extract<WorkerEvent, { type: "job.finished" }>> = {}) =>
  countsOf({
    ...{ type: "job.finished", kind: "draft", outcome: "completed", providerType: "openai" },
    ...change,
  });
const names = (counts: readonly CountedEvent[]) => counts.map(({ event }) => event);

describe("what counts as what (PRD §6)", () => {
  it.each([
    ["draft", ["request_completed", "suggestions_shown"]],
    ["research", ["request_completed", "research_shown"]],
    // Both work on something that is shown already (RS-10 for a claim).
    ["adjust", ["request_completed"]],
    ["check-claim", ["request_completed"]],
    ["test", ["provider_connected"]],
  ] as const)("a finished job of the kind %s", (kind, expected) => {
    const counts = finished({ kind });
    expect(names(counts)).toEqual(expected);
    for (const one of counts) {
      expect(one).toMatchObject({ providerType: "openai", outcome: "completed" });
    }
  });

  it("the installation and the first use of a set have no provider", () => {
    const setId = crypto.randomUUID();
    expect(countsOf({ type: "extension.installed" })).toEqual([
      { event: "installed", providerType: null, outcome: "completed" },
    ]);
    expect(names(countsOf({ type: "draft.used", setId, how: "insert" }))).toEqual([
      "draft_inserted",
    ]);
    const [copied] = countsOf({ type: "draft.used", setId, how: "copy" });
    expect(copied).toEqual({ event: "draft_copied", providerType: null, outcome: "completed" });
    expect(JSON.stringify(copied)).not.toContain(setId);
  });

  it("keeps a cancel, a wrong key, a quota and other failures apart", () => {
    const outcomes = ["cancelled", "E1", "E3", "E9", "destination_changed"] as const;
    const counts = outcomes.flatMap((outcome) => finished({ outcome }));
    expect(names(counts)).toEqual(outcomes.map(() => "request_failed"));
    expect(counts.map(({ outcome }) => outcome)).toEqual([
      ...["cancelled", "e1", "e3", "e9", "destination_changed"],
    ]);
  });

  it("a connection test that fails is no request and connects nothing", () => {
    expect(finished({ kind: "test", outcome: "E1" })).toEqual([]);
  });

  it("has no field for text", () => {
    expectTypeOf<keyof CountedEvent>().toEqualTypeOf<"event" | "providerType" | "outcome">();
  });
});

describe("the flag for the first 24 hours", () => {
  const recorded = {
    installedAt: INSTALLED,
    activatedWithin24h: "unset",
    isFlagDeleted: false,
  } as const;
  const at = (hours: number, minutes = 0) =>
    Date.parse(INSTALLED) + (hours * 60 + minutes) * 60_000;

  it("is yes for a set after 23 h 59 min, and no after 24 h 1 min", () => {
    expect(flagOf(recorded, { now: at(23, 59), isSetShown: true })).toBe("yes");
    expect(flagOf(recorded, { now: at(24, 1), isSetShown: true })).toBe("no");
  });

  it("is open until there is a set or the time is over", () => {
    expect(flagOf(recorded, { now: at(23, 59), isSetShown: false })).toBeNull();
    expect(flagOf(recorded, { now: at(24, 1), isSetShown: false })).toBe("no");
  });

  it.each([
    ["it is worked out already", { ...recorded, activatedWithin24h: "yes" }],
    ["the install time was deleted", { ...recorded, installedAt: null }],
    ["the flag was deleted", { ...recorded, isFlagDeleted: true }],
  ] as const)("does not change if %s", (_name, activation) => {
    expect(flagOf(activation, { now: at(1), isSetShown: true })).toBeNull();
    expect(flagOf(activation, { now: at(25), isSetShown: true })).toBeNull();
  });
});
