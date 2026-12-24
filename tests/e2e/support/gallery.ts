/** The gallery of all components, served without a server. */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect, type Page } from "@playwright/test";
import { build, type Rolldown } from "vite";

const ROOT = fileURLToPath(new URL("../../gallery", import.meta.url));
/** Never leaves the browser: the test answers it with the files of the gallery. */
const ORIGIN = "https://gallery.invalid";
const TYPES: Readonly<Record<string, string>> = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
};

type Files = ReadonlyMap<string, string | Uint8Array>;

export const test = base.extend<object, { files: Files }>({
  files: [
    async ({}, use) => {
      const { output } = (await build({
        root: ROOT,
        configFile: join(ROOT, "vite.config.ts"),
        logLevel: "error",
        build: { write: false },
      })) as Rolldown.RolldownOutput;
      const entries = output.map((file) => {
        const content = file.type === "chunk" ? file.code : file.source;
        return [`/${file.fileName}`, content] as const;
      });
      await use(new Map(entries));
    },
    { scope: "worker" },
  ],

  page: async ({ page, files }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const { pathname } = new URL(route.request().url());
      const path = pathname === "/" ? "/index.html" : pathname;
      const body = files.get(path);
      const contentType = TYPES[path.split(".").at(-1) ?? ""];
      if (body === undefined || !contentType) return route.abort();
      return route.fulfill({ contentType, body: Buffer.from(body) });
    });
    await page.goto(ORIGIN);
    await page.evaluate(() => document.fonts.ready);
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };
/** One component with its states. */
export const group = (page: Page, name: string) => page.locator(`[data-gallery="${name}"]`);
