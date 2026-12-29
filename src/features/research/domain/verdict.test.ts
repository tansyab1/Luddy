import { describe, expect, expectTypeOf, it } from "vitest";
import type { UnverifiedClaim } from "@/shared/messaging/contracts";
import type { RegisteredSource } from "./evidence";
import { insufficient, notChecked, notVerified, verdictOf } from "./verdict";

const claim = { claimId: "claim-1", text: "Sales fell by 50 percent.", query: "sales fall" };
const source = (sourceId: string, excerpt = "Some words."): RegisteredSource => ({
  sourceId,
  title: `Title ${sourceId}`,
  url: `https://${sourceId}.example/`,
  date: null,
  excerpt,
});
const registry = [source("s1"), source("s2"), source("s3", "")];
const shown = ({ sourceId, title, url, date }: RegisteredSource) => ({
  sourceId,
  title,
  url,
  date,
});
const [first, second] = [shown(registry[0]!), shown(registry[1]!)];
const READ = { ...claim, status: "insufficient", sources: registry.map(shown) };

const decide = (status: "supported" | "disputed" | "mixed" | "insufficient", sourceIds: string[]) =>
  verdictOf(claim, { registry, summarisedBy: null }, { status, reason: "A reason.", sourceIds });

describe("the verdict rule (SR-13)", () => {
  it.each(["supported", "disputed", "mixed"] as const)("%s", (status) => {
    const withSource = {
      claimId: claim.claimId,
      text: claim.text,
      status,
      reason: "A reason.",
      summarisedBy: null,
    };
    expect(decide(status, ["s1"])).toEqual({ ...withSource, sources: [first] });
    // An unknown ID is dropped, one that is named twice counts once, and the registry has the order.
    expect(decide(status, ["s2", "s9", "s1", "s1"])).toEqual({
      ...withSource,
      sources: [first, second],
    });
    expect(decide(status, [])).toEqual(READ);
    expect(decide(status, ["s9", "https://s1.example/", "S1"])).toEqual(READ);
    // The comparison never saw a word of this page.
    expect(decide(status, ["s3"])).toEqual(READ);
  });

  it.each([[[]], [["s1"]], [["s9"]]])("insufficient stays insufficient with %j", (ids) => {
    expect(decide("insufficient", ids)).toEqual(READ);
  });

  it("without a reason that can be shown there is no verdict", () => {
    const answer = { status: "supported", reason: "", sourceIds: ["s1"] } as const;
    expect(verdictOf(claim, { registry, summarisedBy: null }, answer)).toEqual(READ);
  });

  it("a verdict on a model's own summary of the pages says so", () => {
    const answer = { status: "supported", reason: "A reason.", sourceIds: ["s1"] } as const;
    expect(verdictOf(claim, { registry, summarisedBy: "openai" }, answer)).toMatchObject({
      status: "supported",
      summarisedBy: "openai",
    });
  });

  it("a search that found nothing leaves a claim open", () => {
    expect(insufficient(claim, [])).toEqual({ ...claim, status: "insufficient", sources: [] });
  });
});

describe("claims without a check", () => {
  it("not verified: the type has no place for a verdict, a reason or a source (AC-015b)", () => {
    expect(notVerified(claim)).toEqual({ ...claim, status: "not-verified" });
    expectTypeOf(notVerified).returns.toEqualTypeOf<UnverifiedClaim>();
    expectTypeOf<keyof UnverifiedClaim>().toEqualTypeOf<"claimId" | "text" | "status" | "query">();
    expectTypeOf<UnverifiedClaim["status"]>().toEqualTypeOf<"not-verified">();
  });

  it("not checked: keeps the query for the next try", () => {
    expect(notChecked(claim)).toEqual({ ...claim, status: "not-checked" });
  });
});
