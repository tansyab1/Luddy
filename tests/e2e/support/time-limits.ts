import type { Worker } from "@playwright/test";
import { TEST_LIMITS_KEY } from "../../../src/shared/config/test-limits-key";
import type { TimeLimitName } from "../../../src/shared/config/time-limits";

/**
 * Makes time limits shorter in the worker of the `e2e` build. Without this call the real limits
 * apply. A worker that Chrome stops and starts again has the real limits again.
 */
export const shortenTimeLimits = (
  worker: Worker,
  limits: Partial<Readonly<Record<TimeLimitName, number>>>,
) =>
  worker.evaluate(([key, values]) => void Reflect.set(globalThis, key, values), [
    TEST_LIMITS_KEY,
    limits,
  ] as const);
