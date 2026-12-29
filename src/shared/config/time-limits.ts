/**
 * The way to read a time limit of `limits.ts`. Every build uses the real limits. In the `e2e` build a
 * test can make one shorter, so that it does not have to wait. The production build does not contain
 * that way: `BUILD_MODE` is a constant there, so the bundler removes the branch.
 */
import { BUILD_MODE } from "./build-parts";
import * as limits from "./limits";
import { TEST_LIMITS_KEY } from "./test-limits-key";

const TIME_LIMITS = {
  HEARTBEAT_INTERVAL_MS: limits.HEARTBEAT_INTERVAL_MS,
  DRAFT_TIMEOUT_CLOUD_MS: limits.DRAFT_TIMEOUT_CLOUD_MS,
  DRAFT_TIMEOUT_LOOPBACK_MS: limits.DRAFT_TIMEOUT_LOOPBACK_MS,
  RESEARCH_CALL_TIMEOUT_MS: limits.RESEARCH_CALL_TIMEOUT_MS,
  RESEARCH_JOB_TIMEOUT_MS: limits.RESEARCH_JOB_TIMEOUT_MS,
  TEST_TIMEOUT_CLOUD_MS: limits.TEST_TIMEOUT_CLOUD_MS,
  TEST_TIMEOUT_LOOPBACK_MS: limits.TEST_TIMEOUT_LOOPBACK_MS,
  LOCAL_CHECK_TIMEOUT_MS: limits.LOCAL_CHECK_TIMEOUT_MS,
} as const;

export type TimeLimitName = keyof typeof TIME_LIMITS;

function shortenedLimit(name: TimeLimitName): number | null {
  const values: unknown = Reflect.get(globalThis, TEST_LIMITS_KEY);
  const value: unknown = values && Reflect.get(values, name);
  return typeof value === "number" && value > 0 && value < TIME_LIMITS[name] ? value : null;
}

export function timeLimit(name: TimeLimitName): number {
  if (BUILD_MODE === "e2e") return shortenedLimit(name) ?? TIME_LIMITS[name];
  return TIME_LIMITS[name];
}
