/** Real production builds with parts left out, in folders of their own (T-080). */
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { copyProject } from "../../setup/project-copy";
import { test as base } from "./setup";

const BUILD_LIMIT_MS = 120_000;
const BUILD = `import { build } from "wxt"; await build({ mode: "production" });`;

/** The build without a search service is the default production build, which exists already. */
const BUILDS = {
  "without Gemini": {
    LUDDY_GEMINI: "off",
    LUDDY_IN_PAGE: "on",
    LUDDY_SEARCH_SERVICES: "tavily",
  },
  "without in-page mode": {
    LUDDY_GEMINI: "on",
    LUDDY_IN_PAGE: "off",
    LUDDY_SEARCH_SERVICES: "tavily",
  },
  "first release": { LUDDY_GEMINI: "off", LUDDY_IN_PAGE: "off", LUDDY_SEARCH_SERVICES: "none" },
} as const;
export type PartBuild = keyof typeof BUILDS;
type Folders = Readonly<Record<PartBuild, string>>;

async function make(name: PartBuild, folder: string): Promise<[PartBuild, string]> {
  copyProject(folder);
  await promisify(execFile)(process.execPath, ["--input-type=module", "-e", BUILD], {
    cwd: folder,
    env: { ...process.env, ...BUILDS[name] },
  });
  return [name, join(folder, ".output/production/chrome-mv3")];
}

export const test = base.extend<{ part: PartBuild | null }, { partFolders: Folders }>({
  /** Null: the build of the project. */
  part: [null, { option: true }],

  partFolders: [
    async ({}, use) => {
      const root = mkdtempSync(join(tmpdir(), "luddy-parts-"));
      const names = Object.keys(BUILDS) as PartBuild[];
      const made = await Promise.all(names.map((name) => make(name, join(root, name))));
      await use(Object.fromEntries(made) as Folders);
      rmSync(root, { recursive: true, force: true });
    },
    { scope: "worker", timeout: BUILD_LIMIT_MS },
  ],

  builtFolder: async ({ part, partFolders, builtFolder }, use) => {
    await use(part ? partFolders[part] : builtFolder);
  },
});

export { expect, MADE_UP_KEY, type Setup } from "./setup";
