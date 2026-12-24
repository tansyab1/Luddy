/** Real production builds of one feature's worker code, for the tests that search what a build holds. */
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { compileTimeConstants, readBuildSettings } from "@/shared/config/build-settings";

const SOURCE = fileURLToPath(new URL("../../src", import.meta.url));

/**
 * For the setup hook that builds, not for a test. A build takes about a second alone and several on a
 * busy computer, and its speed is not what these tests are about.
 */
export const BUILD_LIMIT_MS = 60_000;

/** `entry` is a path below `src`. `env` holds the switches of the build. */
export async function bundleWorker(entry: string, env: Record<string, string>): Promise<string> {
  const { output } = (await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": SOURCE } },
    define: compileTimeConstants(readBuildSettings({ mode: "production", env })),
    build: {
      write: false,
      rollupOptions: { input: `${SOURCE}/${entry}`, preserveEntrySignatures: "strict" },
    },
  })) as Rollup.RollupOutput;
  return output.map((file) => ("code" in file ? file.code : "")).join("\n");
}
