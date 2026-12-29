/**
 * Compares the built manifests with the approved snapshot and scans the production files for code
 * that is loaded or made at runtime (NR-010, NR-108, NR-115). The snapshot changes only through a
 * new ADR. Run it through `pnpm check:manifest`, which builds first.
 */
import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import packageJson from "../package.json" with { type: "json" };
import snapshot from "./manifest.snapshot.json" with { type: "json" };

const BUILDS = { production: ".output/production/chrome-mv3", e2e: ".output/e2e/chrome-mv3" };
const SCANNED_TYPES = new Set([".js", ".html"]);

/** What must never be in a package: Chrome does not allow remote code, and our policy no `eval`. */
const FORBIDDEN_CODE = [
  { type: ".js", name: "eval", pattern: /(?<![\w$.])eval\s*\(/ },
  { type: ".js", name: "the Function constructor", pattern: /\bnew\s+Function\s*\(/ },
  {
    type: ".js",
    name: "a remote script",
    pattern: /\b(?:import|importScripts)\s*\(\s*["'`](?:https?:)?\/\//,
  },
  {
    type: ".js",
    name: "a remote module",
    pattern: /\b(?:from|import)\s*["'](?:https?:)?\/\//,
  },
  {
    type: ".html",
    name: "a remote script",
    pattern: /<script\b[^>]*\bsrc\s*=\s*["']?(?:https?:)?\/\//i,
  },
  { type: ".html", name: "an inline script", pattern: /<script\b(?![^>]*\bsrc\s*=)[^>]*>/i },
];

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Lists every field that differs, by its path. Lists must match in order.
 * @param {unknown} expected @param {unknown} actual @param {string} [path] @returns {string[]} */
function differences(expected, actual, path = "") {
  if (isRecord(expected) && isRecord(actual)) {
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
    return [...keys].flatMap((key) =>
      differences(expected[key], actual[key], path ? `${path}.${key}` : key),
    );
  }
  const [wanted, found] = [JSON.stringify(expected), JSON.stringify(actual)];
  return wanted === found
    ? []
    : [`${path}: approved ${wanted ?? "nothing"}, built ${found ?? "nothing"}`];
}

/**
 * @typedef {{ manifest: object, e2eHostPermissions: string[] }} Snapshot
 * @param {{ manifest: object, mode: "production" | "e2e", snapshot: Snapshot, version: string }} input
 * @returns {string[]} one line for each difference
 */
export function manifestProblems({ manifest, mode, snapshot, version }) {
  const { version_name: versionName, ...rest } = /** @type {Record<string, unknown>} */ (manifest);
  const approved = {
    ...snapshot.manifest,
    version,
    ...(mode === "e2e" && { host_permissions: snapshot.e2eHostPermissions }),
  };
  const isNamedAfterVersion = String(versionName).split(" ")[0] === version;
  return [
    ...differences(approved, rest),
    ...(isNamedAfterVersion ? [] : [`version_name: must start with ${version}`]),
  ];
}

/** @param {{ file: string, text: string }[]} files @returns {string[]} */
export function bundleProblems(files) {
  return files.flatMap(({ file, text }) =>
    FORBIDDEN_CODE.filter(({ type, pattern }) => type === extname(file) && pattern.test(text)).map(
      ({ name }) => `${file}: contains ${name}`,
    ),
  );
}

/** @param {string} folder */
async function readScannedFiles(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile() && SCANNED_TYPES.has(extname(entry.name)))
    .map((entry) => join(entry.parentPath, entry.name));
  return Promise.all(
    paths.map(async (path) => ({
      file: relative(folder, path),
      text: await readFile(path, "utf8"),
    })),
  );
}

/** @param {string} folder @returns {Promise<object>} */
export const readManifest = async (folder) =>
  z.looseObject({}).parse(JSON.parse(await readFile(join(folder, "manifest.json"), "utf8")));

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { version } = packageJson;
  const production = await readManifest(join(root, BUILDS.production));
  const e2e = await readManifest(join(root, BUILDS.e2e));
  const files = await readScannedFiles(join(root, BUILDS.production));
  const problems = [
    ...manifestProblems({ manifest: production, mode: "production", snapshot, version }).map(
      (problem) => `production: ${problem}`,
    ),
    ...manifestProblems({ manifest: e2e, mode: "e2e", snapshot, version }).map(
      (problem) => `e2e: ${problem}`,
    ),
    ...bundleProblems(files),
  ];
  if (problems.length > 0) {
    console.error(`The build differs from the approved one:\n${problems.join("\n")}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Manifest: both builds match the snapshot. ${files.length} packaged files scanned.`);
}

if (import.meta.main) await main();
