import { fileURLToPath } from "node:url";
import { type Rolldown, build } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { type BuildMode, compileTimeConstants, readBuildSettings } from "./build-settings";
import * as limits from "./limits";
import { TEST_LIMITS_KEY } from "./test-limits-key";
import { type TimeLimitName, timeLimit } from "./time-limits";

const NAMES = Object.keys(limits).filter((name) => name.endsWith("_MS")) as TimeLimitName[];
const shorten = (values: unknown) => Reflect.set(globalThis, TEST_LIMITS_KEY, values);

afterEach(() => Reflect.deleteProperty(globalThis, TEST_LIMITS_KEY));

describe("timeLimit in the e2e build", () => {
  it("is the real limit of limits.ts for every time limit", () => {
    expect(NAMES).toHaveLength(8);
    for (const name of NAMES) expect(timeLimit(name)).toBe(limits[name]);
  });

  it("can be shortened by a test, one limit at a time", () => {
    shorten({ DRAFT_TIMEOUT_CLOUD_MS: 50 });

    expect(timeLimit("DRAFT_TIMEOUT_CLOUD_MS")).toBe(50);
    expect(timeLimit("RESEARCH_JOB_TIMEOUT_MS")).toBe(limits.RESEARCH_JOB_TIMEOUT_MS);
  });

  it.each([0, -1, 60_001, Number.NaN, "50", null])("ignores %j: it does not shorten", (value) => {
    shorten({ DRAFT_TIMEOUT_CLOUD_MS: value });

    expect(timeLimit("DRAFT_TIMEOUT_CLOUD_MS")).toBe(limits.DRAFT_TIMEOUT_CLOUD_MS);
  });
});

describe("what a bundle contains", () => {
  const PROBE = "virtual:probe";
  const bundle = async (mode: BuildMode) => {
    const output = (await build({
      configFile: false,
      logLevel: "silent",
      define: compileTimeConstants(readBuildSettings({ mode, env: {} })),
      resolve: { alias: { "@": fileURLToPath(new URL("../..", import.meta.url)) } },
      plugins: [
        {
          name: "probe",
          resolveId: (id) => (id === PROBE ? `\0${PROBE}` : null),
          load: (id) =>
            id === `\0${PROBE}`
              ? 'import { timeLimit } from "@/shared/config/time-limits"; globalThis.probe = timeLimit;'
              : null,
        },
      ],
      build: { write: false, minify: false, rollupOptions: { input: PROBE } },
    })) as Rolldown.RolldownOutput;
    return output.output.map((file) => ("code" in file ? file.code : "")).join("\n");
  };

  it("production holds the limits and no way to change them; e2e holds the way", async () => {
    const production = await bundle("production");
    const e2e = await bundle("e2e");

    expect(production).toMatch(/240_?000|24e4/);
    expect(production).not.toContain(TEST_LIMITS_KEY);
    expect(e2e).toContain(TEST_LIMITS_KEY);
  });
});
