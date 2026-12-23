import { describe, expect, it } from "vitest";
import { appError } from "@/shared/messaging/errors";
import type { NetworkFailureReason } from "@/shared/net/network-failure";
import { networkProblem, providerFailure, statusProblem, wordProblem } from "./errors";

const online = { isOnline: true, isLoopback: false };

describe("an error status", () => {
  it.each([
    [401, "invalid_api_key", "E1"],
    [401, "anything_else", "E1"],
    [404, "model_not_found", "E2"],
    [404, "anything_else", "E9"],
    [429, "insufficient_quota", "E3"],
    [429, "credit_balance_exhausted", "E3"],
    [429, "organization_spend_limit_exceeded", "E3"],
    [429, "project_spend_limit_exceeded", "E3"],
    [429, "api_key_spend_limit_exceeded", "E3"],
    [429, "organization_usage_limit_exceeded", "E3"],
    [429, "rate_limit_exceeded", "E7"],
    [429, "slow_down", "E7"],
    [500, "server_error", "E6"],
    [503, "server_is_overloaded", "E6"],
    [599, "", "E6"],
    [400, "context_length_exceeded", "E14"],
    [400, "invalid_prompt", "E9"],
    [403, "unsupported_country", "E9"],
    [418, "", "E9"],
  ])("%i with %s is %s", (status, word, code) => {
    expect(statusProblem(status, [word]).code).toBe(code);
  });

  it("finds the word in any field", () => {
    expect(statusProblem(429, ["insufficient_quota", "something_new"]).code).toBe("E3");
    expect(statusProblem(429, []).code).toBe("E7");
  });
});

describe("an error inside an answer that began well", () => {
  it.each([
    ["invalid_api_key", "E1"],
    ["model_not_found", "E2"],
    ["credit_balance_exhausted", "E3"],
    ["server_error", "E6"],
    ["server_is_overloaded", "E6"],
    ["rate_limit_exceeded", "E7"],
    ["slow_down", "E7"],
    ["context_length_exceeded", "E14"],
    ["something_new", "E9"],
  ])("%s is %s", (word, code) => {
    expect(wordProblem([word]).code).toBe(code);
  });
});

describe("a failed connection", () => {
  it.each<[NetworkFailureReason, string]>([
    ["connection_failed", "E6"],
    ["redirect_refused", "E6"],
    ["broken_stream", "E9"],
    ["too_large", "E9"],
    ["incomplete", "E9"],
    ["malformed", "E9"],
    ["address_refused", "E9"],
    ["origin_mismatch", "E9"],
    ["aborted", "E9"],
    // Only the key can make a header that cannot be sent.
    ["invalid_request", "E1"],
  ])("%s is %s", (reason, code) => {
    expect(networkProblem(reason, online)).toEqual({ code, reason });
  });

  it.each(["connection_failed", "broken_stream"] as const)(
    "%s without a network is E5",
    (reason) => {
      expect(networkProblem(reason, { isOnline: false, isLoopback: false }).code).toBe("E5");
    },
  );

  it("this computer can be reached without a network, so there it is never E5", () => {
    expect(networkProblem("connection_failed", { isOnline: false, isLoopback: true }).code).toBe(
      "E6",
    );
  });
});

describe("providerFailure", () => {
  it("fits the contract and names the provider", () => {
    const { error } = providerFailure("openai", { code: "E3", reason: "no_credit" });

    expect(appError.parse(error)).toEqual({ code: "E3", reason: "no_credit", provider: "openai" });
  });
});
