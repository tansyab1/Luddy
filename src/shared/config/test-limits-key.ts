/**
 * The global in which a test puts shorter time limits, see `time-limits.ts`. It has its own file
 * because Playwright reads it too, and there the constants of a build do not exist.
 */
export const TEST_LIMITS_KEY = "__LUDDY_TEST_TIME_LIMITS__";
