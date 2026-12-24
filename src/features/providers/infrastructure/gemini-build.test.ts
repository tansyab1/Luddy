/** AC-030c: a build without Gemini holds neither its adapter nor its address. */
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { expect, it } from "vitest";
import { compileTimeConstants, readBuildSettings } from "@/shared/config/build-settings";

const SOURCE = fileURLToPath(new URL("../../../", import.meta.url));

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

const SIGNS = [
  "generativelanguage",
  "googleapis",
  "x-goog-api-key",
  "v1beta",
  "system_instruction",
  "interaction.completed",
];

it("a build with Gemini holds all of its signs, so the search below can find them", async () => {
  const code = await bundle({});

  expect(SIGNS.filter((sign) => !code.includes(sign))).toEqual([]);
});

it("a build without Gemini holds none of them, but still the other adapters", async () => {
  const code = await bundle({ LUDDY_GEMINI: "off" });

  expect(SIGNS.filter((sign) => code.includes(sign))).toEqual([]);
  expect(code).toContain("api.anthropic.com");
});
