import { describe, expectTypeOf, it } from "vitest";
import type {
  CheckedClaim,
  JobRequest,
  MessageType,
  PageJobRequest,
  RequestFrom,
  ResearchResult,
  ResponseData,
  UnverifiedClaim,
} from "./contracts";
import type { SearchServiceId as BuildSearchServiceId } from "@/shared/config/build-settings";
import type { AppError, ErrorCode, PolicyReason, SearchServiceId } from "./errors";

type ClaimsOnly = Extract<ResearchResult, { mode: "claims-only" }>;
type KeysOfUnion<T> = T extends unknown ? keyof T : never;

/** Checked by `pnpm typecheck`. At run time these tests do nothing. */
describe("types of the contract", () => {
  it("claims-only results cannot hold a verdict", () => {
    expectTypeOf<ClaimsOnly["claims"][number]>().toEqualTypeOf<UnverifiedClaim>();
    expectTypeOf<UnverifiedClaim["status"]>().toEqualTypeOf<"not-verified">();
    expectTypeOf<Extract<keyof UnverifiedClaim, "sources" | "reason">>().toBeNever();
  });

  it("a verdict always has a first source", () => {
    type Verdict = Extract<CheckedClaim, { status: "supported" | "disputed" | "mixed" }>;

    expectTypeOf<Verdict["sources"][0]>().toHaveProperty("url");
    expectTypeOf<Verdict["status"]>().toEqualTypeOf<"supported" | "disputed" | "mixed">();
  });

  it("page jobs draft and adjust only, without a tab", () => {
    expectTypeOf<PageJobRequest["kind"]>().toEqualTypeOf<"draft" | "adjust">();
    expectTypeOf<Extract<KeysOfUnion<PageJobRequest>, "tabId">>().toBeNever();
  });

  it("the connection test is a job called test", () => {
    expectTypeOf<Extract<JobRequest, { kind: "test" }>>().toHaveProperty("target");
    expectTypeOf<JobRequest["kind"]>().toEqualTypeOf<
      "draft" | "adjust" | "research" | "check-claim" | "test"
    >();
  });

  it("requests and answers follow from the message type", () => {
    expectTypeOf<RequestFrom<"app", "mode.set">["mode"]>().toEqualTypeOf<
      "in-page" | "side-panel"
    >();
    expectTypeOf<RequestFrom<"page", "mode.set">>().toBeNever();
    expectTypeOf<ResponseData<"secret.set">>().toEqualTypeOf<{ last4: string }>();
    expectTypeOf<"page.research">().not.toExtend<MessageType>();
  });

  it("the contract and the build settings know the same search services", () => {
    expectTypeOf<SearchServiceId>().toEqualTypeOf<BuildSearchServiceId>();
  });

  it("an error has a fixed code, and a policy refusal a fixed reason", () => {
    expectTypeOf<AppError["code"]>().toEqualTypeOf<ErrorCode | "policy">();
    expectTypeOf<Extract<AppError, { code: "policy" }>["reason"]>().toEqualTypeOf<PolicyReason>();
  });
});
