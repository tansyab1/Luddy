import { defineConfig, type ConfigEnv } from "wxt";
import packageJson from "./package.json" with { type: "json" };
import {
  compileTimeConstants,
  readBuildSettings,
  versionName,
} from "./src/shared/config/build-settings";

// WXT reads `.env` files after this file, so the settings are read inside the functions below.
const settingsFor = ({ mode }: ConfigEnv) => readBuildSettings({ mode, env: process.env });

export default defineConfig({
  srcDir: "src",
  outDir: ".output",
  outDirTemplate: "{{mode}}/{{browser}}-mv{{manifestVersion}}",
  // Imports stay explicit, so that WXT can be replaced (architecture §10).
  imports: false,
  modules: ["@wxt-dev/module-react"],
  manifest: (env) => ({
    version: packageJson.version,
    version_name: versionName(settingsFor(env), packageJson.version),
  }),
  vite: (env) => ({ define: compileTimeConstants(settingsFor(env)) }),
});
