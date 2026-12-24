/** R-030: a build without search services holds nothing of Tavily, also not its name. */
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { expect, it } from "vitest";
import { compileTimeConstants, readBuildSettings } from "@/shared/config/build-settings";

const SOURCE = fileURLToPath(new URL("../../../", import.meta.url));

/** Everything that the background worker of a production build holds. */
async function bundle(env: Record<string, string>): Promise<string> {
  const { output } = (await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": SOURCE.replace(/\/$/, "") } },
    define: compileTimeConstants(readBuildSettings({ mode: "production", env })),
    build: {
      write: false,
      rollupOptions: {
        input: fileURLToPath(new URL("../worker.ts", import.meta.url)),
        preserveEntrySignatures: "strict",
      },
    },
  })) as Rollup.RollupOutput;
  return output.map((file) => ("code" in file ? file.code : "")).join("\n");
}

const SIGNS = ["Tavily", "tavily.com", "search_depth", "include_answer", "published_date"];

it("a build with the service holds all of its signs, so the search below can find them", async () => {
  const code = await bundle({ LUDDY_SEARCH_SERVICES: "tavily" });

  expect(SIGNS.filter((sign) => !code.includes(sign))).toEqual([]);
});

it.each([
  ["is told so", { LUDDY_SEARCH_SERVICES: "none" }],
  ["is told nothing", {}],
  [
    "is for the beta channel and is told nothing about it",
    { LUDDY_CHANNEL: "beta", LUDDY_PRIVACY_POLICY_URL: "https://example.org/privacy" },
  ],
])("a production build that %s holds none of them, but still native search", async (_name, env) => {
  const code = await bundle(env);

  expect(SIGNS.filter((sign) => code.includes(sign))).toEqual([]);
  expect(code).toContain("web_search_20250305");
});
