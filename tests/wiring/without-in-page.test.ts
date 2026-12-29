/** Builds Luddy without in-page mode, and looks at what is in the package (RS-21). */
import { execFile } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, expect, it } from "vitest";
import { copyProject } from "../setup/project-copy";

const BUILD_LIMIT_MS = 60_000;
const BUILD = `import { build } from "wxt"; await build({ mode: "production" });`;

let folder = "";
let files: readonly string[] = [];

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "luddy-build-"));
  copyProject(folder);
  await promisify(execFile)(process.execPath, ["--input-type=module", "-e", BUILD], {
    cwd: folder,
    env: { ...process.env, LUDDY_IN_PAGE: "off" },
  });
  files = globSync(".output/**/*", { cwd: folder, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name));
}, BUILD_LIMIT_MS);
afterAll(() => rm(folder, { recursive: true, force: true }));

const holding = (words: RegExp) =>
  files.filter(
    (file) => /\.(js|json|html|css)$/.test(file) && words.test(readFileSync(file, "utf8")),
  );

it("has no script for LinkedIn's page, and the worker registers none", () => {
  expect(files.some((file) => file.endsWith("background.js"))).toBe(true);
  expect(files.filter((file) => /(trigger|card|font)\.js$/.test(file))).toEqual([]);
  expect(holding(/registerContentScripts|luddy-trigger/)).toEqual([]);
});

it("says nothing about in-page mode, and asks for no access to LinkedIn", () => {
  expect(
    holding(
      /In LinkedIn's page|In-page mode is paused|Research this post|Access to linkedin\.com|Removing access/,
    ),
  ).toEqual([]);
  // The worker's signal names the address too, but without access Chrome lists no tab for it.
  const asking = holding(/https:\/\/www\.linkedin\.com\/\*/);
  expect(asking.filter((file) => !file.endsWith("background.js"))).toEqual([]);
});
