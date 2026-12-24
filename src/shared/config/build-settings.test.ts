import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { describe, expect, it } from "vitest";
import {
  BUILD_MODE,
  HAS_GEMINI,
  HAS_IN_PAGE,
  RELEASE_CHANNEL,
  SEARCH_SERVICE_IDS,
} from "./build-parts";
import {
  compileTimeConstants,
  readBuildSettings,
  searchServicesLine,
  versionName,
} from "./build-settings";

const ALL_PARTS = { searchServices: ["tavily"], gemini: true, inPage: true };
const PRIVACY_POLICY = "https://luddy.invalid/privacy";

it("a build says in words which search services it holds", () => {
  const said = (env: Record<string, string>) =>
    searchServicesLine(readBuildSettings({ mode: "production", env }));
  expect(said({ LUDDY_SEARCH_SERVICES: "tavily" })).toBe("Search services in this build: tavily");
  expect(said({})).toBe("Search services in this build: none");
});

describe("readBuildSettings", () => {
  it.each(["dev", "e2e"])("includes every part in %s", (mode) => {
    expect(readBuildSettings({ mode, env: {} })).toEqual({
      mode,
      channel: null,
      parts: ALL_PARTS,
      privacyPolicyUrl: "",
    });
  });

  it("a production build holds a search service only if it is told so", () => {
    const servicesWith = (env: Record<string, string>) =>
      readBuildSettings({ mode: "production", env }).parts;

    expect(servicesWith({})).toEqual({ ...ALL_PARTS, searchServices: [] });
    expect(servicesWith({ LUDDY_SEARCH_SERVICES: "tavily" })).toEqual(ALL_PARTS);
  });

  it.each(["beta", "public"])("a %s build with a search service cannot be made", (channel) => {
    const env = {
      LUDDY_CHANNEL: channel,
      LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY,
      LUDDY_SEARCH_SERVICES: "tavily",
    };
    const make = () => readBuildSettings({ mode: "production", env });

    expect(make).toThrow("no search service has been approved for a release");
    expect(make).toThrow("LUDDY_SEARCH_SERVICES");
    expect(() =>
      readBuildSettings({ mode: "production", env: { ...env, LUDDY_SEARCH_SERVICES: "none" } }),
    ).not.toThrow();
  });

  it("reads each part", () => {
    const env = {
      LUDDY_SEARCH_SERVICES: "none",
      LUDDY_GEMINI: "off",
      LUDDY_IN_PAGE: "on",
      LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY,
    };

    expect(readBuildSettings({ mode: "e2e", env })).toEqual({
      mode: "e2e",
      channel: null,
      parts: { searchServices: [], gemini: false, inPage: true },
      privacyPolicyUrl: PRIVACY_POLICY,
    });
  });

  it("leaves a part out of a channel build unless it is named", () => {
    const env = {
      LUDDY_CHANNEL: "beta",
      LUDDY_IN_PAGE: "on",
      LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY,
    };

    expect(readBuildSettings({ mode: "production", env })).toMatchObject({
      channel: "beta",
      parts: { searchServices: [], gemini: false, inPage: true },
    });
  });

  it("treats an empty value as not set and ignores other programs' variables", () => {
    const env = { LUDDY_CHANNEL: "", LUDDY_GEMINI: "", PATH: "/bin", GEMINI: "off" };

    expect(readBuildSettings({ mode: "production", env })).toMatchObject({
      channel: null,
      parts: { ...ALL_PARTS, searchServices: [] },
    });
  });

  it.each([
    ["an unknown mode", "staging", {}, "mode"],
    ["WXT's own development mode", "development", {}, "mode"],
    ["an unknown channel", "production", { LUDDY_CHANNEL: "nightly" }, "LUDDY_CHANNEL"],
    [
      "an unknown service",
      "e2e",
      { LUDDY_SEARCH_SERVICES: "tavily,brave" },
      "LUDDY_SEARCH_SERVICES",
    ],
    [
      "a service named twice",
      "e2e",
      { LUDDY_SEARCH_SERVICES: "tavily,tavily" },
      "LUDDY_SEARCH_SERVICES",
    ],
    ["an unknown switch value", "e2e", { LUDDY_GEMINI: "yes" }, "LUDDY_GEMINI"],
    ["an unknown key", "e2e", { LUDDY_GEMNI: "off" }, "LUDDY_GEMNI"],
    [
      "a policy address without HTTPS",
      "e2e",
      { LUDDY_PRIVACY_POLICY_URL: "http://a.invalid" },
      "LUDDY_PRIVACY_POLICY_URL",
    ],
    [
      "a channel without a policy address",
      "production",
      { LUDDY_CHANNEL: "public" },
      "LUDDY_PRIVACY_POLICY_URL",
    ],
    [
      "a channel for a test build",
      "e2e",
      { LUDDY_CHANNEL: "beta", LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY },
      "LUDDY_CHANNEL",
    ],
  ])("refuses %s and names it", (_name, mode, env, expected) => {
    expect(() => readBuildSettings({ mode, env })).toThrow("Luddy cannot be built");
    expect(() => readBuildSettings({ mode, env })).toThrow(expected);
  });
});

describe("versionName", () => {
  const settingsFor = (env: Record<string, string>) =>
    readBuildSettings({
      mode: "production",
      env: { ...env, LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY },
    });

  it("marks a build without a channel as not for release", () => {
    expect(versionName(settingsFor({}), "0.1.0")).toBe(
      "0.1.0 (development build, not for release)",
    );
  });

  it("names the beta channel and leaves a public version plain", () => {
    expect(versionName(settingsFor({ LUDDY_CHANNEL: "beta" }), "0.1.0")).toBe("0.1.0 (beta)");
    expect(versionName(settingsFor({ LUDDY_CHANNEL: "public" }), "0.1.0")).toBe("0.1.0");
  });
});

describe("compile-time parts", () => {
  const BUILD_PARTS_FILE = fileURLToPath(new URL("./build-parts.ts", import.meta.url));
  const MODULES: Record<string, string> = {
    "virtual:entry": `
      import { BUILD_MODE, HAS_GEMINI, HAS_IN_PAGE, HAS_TAVILY, PRIVACY_POLICY_URL, SEARCH_SERVICE_IDS }
        from ${JSON.stringify(BUILD_PARTS_FILE)};
      import { gemini } from "virtual:gemini";
      import { tavily } from "virtual:tavily";
      globalThis.parts = [
        ...(HAS_GEMINI ? [gemini] : []),
        ...(HAS_TAVILY ? [tavily] : []),
        HAS_IN_PAGE ? "in-page-code" : "panel-code",
        BUILD_MODE, PRIVACY_POLICY_URL, SEARCH_SERVICE_IDS.length,
      ];`,
    "virtual:gemini": `export const gemini = { address: "gemini-address" };`,
    "virtual:tavily": `export const tavily = { address: "tavily-address" };`,
  };

  async function bundle(env: Record<string, string>): Promise<string> {
    const settings = readBuildSettings({ mode: "production", env });
    const output = (await build({
      configFile: false,
      logLevel: "silent",
      define: compileTimeConstants(settings),
      plugins: [
        {
          name: "virtual-modules",
          resolveId: (id) => (id in MODULES ? id : undefined),
          load: (id) => MODULES[id],
        },
      ],
      build: { write: false, rollupOptions: { input: "virtual:entry" } },
    })) as Rollup.RollupOutput;
    return output.output.map((file) => ("code" in file ? file.code : "")).join("\n");
  }

  it("gives unit tests a build with every part", () => {
    expect({ BUILD_MODE, RELEASE_CHANNEL, SEARCH_SERVICE_IDS, HAS_GEMINI, HAS_IN_PAGE }).toEqual({
      BUILD_MODE: "e2e",
      RELEASE_CHANNEL: null,
      SEARCH_SERVICE_IDS: ["tavily"],
      HAS_GEMINI: true,
      HAS_IN_PAGE: true,
    });
  });

  it("puts every part but the search services in the package by default", async () => {
    const code = await bundle({});

    expect(code).toContain("gemini-address");
    expect(code).not.toContain("tavily");
    expect(await bundle({ LUDDY_SEARCH_SERVICES: "tavily" })).toContain("tavily-address");
    expect(code).toContain("in-page-code");
  });

  it("drops the code of parts that are left out", async () => {
    const code = await bundle({
      LUDDY_SEARCH_SERVICES: "none",
      LUDDY_GEMINI: "off",
      LUDDY_IN_PAGE: "off",
      LUDDY_PRIVACY_POLICY_URL: PRIVACY_POLICY,
    });

    expect(code).not.toMatch(/gemini|tavily|in-page/);
    expect(code).toContain("panel-code");
    expect(code).toContain(PRIVACY_POLICY);
  });
});
