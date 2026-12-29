/**
 * The second half of `pnpm release:package`. `package-release.mjs` starts it inside the commit that it
 * has taken out of git, so the policy, the check and the code all come from that commit. It asks
 * `check-release.mjs`, builds with exactly the parts that were checked, looks at the result, and only
 * then gives the archive its name.
 */
import { existsSync } from "node:fs";
import { readdir, readFile, rename, rm } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { zip } from "wxt";
import packageJson from "../package.json" with { type: "json" };
import { bundleProblems, manifestProblems, readManifest } from "./check-manifest.mjs";
import { checkRelease, COMMIT_VARIABLE, RELEASE_FOLDER, WORK_FOLDER } from "./check-release.mjs";
import snapshot from "./manifest.snapshot.json" with { type: "json" };

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const TEXT_FILES = new Set([".js", ".json", ".html", ".css"]);

/**
 * @typedef {import("../src/shared/config/build-settings.ts").BuildSettings} BuildSettings
 * @typedef {{ file: string, text: string }} PackagedFile
 */

/** What shows that a part is in the package although the settings leave it out.
 * @type {{ name: string, isIn: (parts: BuildSettings["parts"]) => boolean, file?: RegExp,
 *   text: RegExp }[]} */
const SIGNS = [
  { name: "Gemini", isIn: ({ gemini }) => gemini, text: /generativelanguage|googleapis/ },
  {
    name: "a search service",
    isIn: ({ searchServices }) => searchServices.length > 0,
    text: /Tavily|tavily\.com|search_depth|include_answer/,
  },
  {
    name: "in-page mode",
    isIn: ({ inPage }) => inPage,
    file: /(?:trigger|card|font)\.js$/,
    text: /registerContentScripts/,
  },
  {
    name: "the draft of the privacy policy",
    isIn: () => false,
    file: /(?:^|\/)privacy-draft\.html$/,
    text: /This is a draft, not the final policy/,
  },
  { name: "the mark of a development build", isIn: () => false, text: /not for release/ },
];

/** @param {PackagedFile[]} files @param {BuildSettings} settings @returns {string[]} */
export function packageProblems(files, { parts }) {
  const absent = SIGNS.filter(({ isIn }) => !isIn(parts));
  return [
    ...files.flatMap(({ file, text }) =>
      absent
        .filter((sign) => sign.file?.test(file) || sign.text.test(text))
        .map(({ name }) => `${file}: holds ${name}`),
    ),
    ...bundleProblems(files),
  ];
}

/** @param {string} folder @returns {Promise<PackagedFile[]>} */
async function readTexts(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  return Promise.all(
    paths.map(async (path) => ({
      file: relative(folder, path),
      text: TEXT_FILES.has(extname(path)) ? await readFile(path, "utf8") : "",
    })),
  );
}

/**
 * Each switch has a value here, because WXT fills in what is missing or empty from `.env` files.
 * @param {BuildSettings} settings
 */
const variablesFor = ({ channel, parts, privacyPolicyUrl }) => ({
  LUDDY_CHANNEL: String(channel),
  LUDDY_SEARCH_SERVICES: parts.searchServices.join(",") || "none",
  LUDDY_GEMINI: parts.gemini ? "on" : "off",
  LUDDY_IN_PAGE: parts.inPage ? "on" : "off",
  LUDDY_PRIVACY_POLICY_URL: privacyPolicyUrl,
});

/** @param {string} root @param {BuildSettings} settings */
async function buildArchive(root, settings) {
  Object.assign(process.env, variablesFor(settings));
  const outDir = join(root, WORK_FOLDER);
  const [archive = ""] = await zip({ root, mode: "production", outDir });
  const built = join(outDir, "production/chrome-mv3");
  const [files, manifest] = [await readTexts(built), await readManifest(built)];
  const { version } = packageJson;
  const problems = [
    ...manifestProblems({ manifest, mode: "production", snapshot, version }),
    ...packageProblems(files, settings),
  ];
  return { archive, problems };
}

/** @param {string} root @param {string[]} args @returns {Promise<string[]>} what stops the package */
async function buildRelease(root, args) {
  // A folder with a repository is where somebody works, and not one commit. A copy without one can
  // hold a changed policy: only `package-release.mjs` has compared the files with a commit.
  const isStartedAlone = !COMMIT.test(process.env[COMMIT_VARIABLE] ?? "");
  if (isStartedAlone || existsSync(join(root, ".git"))) {
    return ["Only pnpm release:package makes a package (R-035)"];
  }
  const { settings, problems } = await checkRelease({ root, args, env: process.env });
  if (!settings || problems.length > 0) return problems;
  try {
    const built = await buildArchive(root, settings);
    if (built.problems.length > 0) return built.problems;
    const name = `luddy-${packageJson.version}-${settings.channel}.zip`;
    await rename(built.archive, join(root, RELEASE_FOLDER, name));
    return [];
  } finally {
    await rm(join(root, WORK_FOLDER), { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const problems = await buildRelease(ROOT, process.argv.slice(2)).catch((error) => [
    String(error),
  ]);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  }
}
