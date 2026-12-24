import tailwindcss from "@tailwindcss/vite";
import { type ConfigEnv, defineConfig, type UserManifest } from "wxt";
import packageJson from "./package.json" with { type: "json" };
import {
  compileTimeConstants,
  readBuildSettings,
  searchServicesLine,
  versionName,
} from "./src/shared/config/build-settings";

// Read when a build starts, because WXT loads `.env` files after this file.
const settingsFor = ({ mode }: Pick<ConfigEnv, "mode">) =>
  readBuildSettings({ mode, env: process.env });

const HOSTS = ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"];

/** Scripts for LinkedIn's page. A build without in-page mode leaves them out (RS-21). */
const IN_PAGE_ENTRYPOINTS = new Set(["trigger", "card", "font"]);

/** Architecture §8. `style-src` is open for the style elements that Radix adds at runtime. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self'",
  "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

/** ADR-0004. `scripts/manifest.snapshot.json` holds the approved result. */
const manifestFor = (env: ConfigEnv): UserManifest => ({
  name: "__MSG_extension_name__",
  description: "__MSG_extension_description__",
  default_locale: "en",
  version: packageJson.version,
  version_name: versionName(settingsFor(env), packageJson.version),
  minimum_chrome_version: "116",
  action: { default_title: "__MSG_extension_name__" },
  commands: { _execute_action: { suggested_key: { default: "Alt+Shift+L" } } },
  permissions: ["storage", "sidePanel", "contextMenus", "scripting"],
  optional_host_permissions: HOSTS,
  content_security_policy: { extension_pages: CONTENT_SECURITY_POLICY },
  // Tests cannot click Chrome's permission prompt, so their build holds the hosts from the start.
  ...(env.mode === "e2e" && { host_permissions: HOSTS }),
});

export default defineConfig({
  srcDir: "src",
  outDir: ".output",
  outDirTemplate: "{{mode}}/{{browser}}-mv{{manifestVersion}}",
  imports: false,
  modules: ["@wxt-dev/module-react"],
  manifest: manifestFor,
  hooks: {
    "build:before": (wxt) => wxt.logger.info(searchServicesLine(settingsFor(wxt.config))),
    "entrypoints:found": (wxt, entrypoints) => {
      if (settingsFor(wxt.config).parts.inPage) return;
      const kept = entrypoints.filter(({ name }) => !IN_PAGE_ENTRYPOINTS.has(name));
      entrypoints.splice(0, entrypoints.length, ...kept);
    },
  },
  vite: (env) => ({
    plugins: [tailwindcss()],
    define: compileTimeConstants(settingsFor(env)),
  }),
});
