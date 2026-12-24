/**
 * Makes the package for the Chrome Web Store (R-035). It takes one commit out of git into a new
 * temporary folder, installs there exactly what the lockfile names, and lets the commit's own
 * `build-release.mjs` check and build. So nothing that lies only on this computer can get in: ignored
 * files, changes that git was told to hide, changed packages, or settings of the shell. After any
 * refusal there is no package, not even an older one.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { checkRelease, POLICY_FILE, refusal, RELEASE_FOLDER } from "./check-release.mjs";
import { stopRequest } from "./dev.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MOST_OUTPUT = 64 * 1024 * 1024;
/** What the user decides for a package. Everything else that the shell has set stays outside. */
const SETTINGS = [
  "LUDDY_CHANNEL",
  "LUDDY_SEARCH_SERVICES",
  "LUDDY_GEMINI",
  "LUDDY_IN_PAGE",
  "LUDDY_PRIVACY_POLICY_URL",
];
const FILE_MODES = new Set(["100644", "100755"]);

/** @typedef {Record<string, string | undefined>} Environment */

/** @param {readonly string[]} names @returns {Environment} */
const pick = (names) => Object.fromEntries(names.map((name) => [name, process.env[name]]));

/** A reason that a person can act on, without a stack. */
class Refusal extends Error {}

/** @param {AbortSignal} signal */
function commandsWith(signal) {
  /** @param {string} name @param {string[]} args @param {{ cwd: string, env: Environment }} place */
  const run = async (name, args, { cwd, env }) => {
    const options = {
      cwd,
      env,
      signal,
      maxBuffer: MOST_OUTPUT,
      encoding: /** @type {const} */ ("buffer"),
    };
    const running = promisify(execFile)(name, args, options);
    const closed = new Promise((resolve) => running.child.once("close", resolve));
    try {
      return (await running).stdout;
    } finally {
      // A stop is reported before the program has ended, and until then it can still write files.
      await closed;
    }
  };
  return run;
}
/** @typedef {ReturnType<typeof commandsWith>} Run */

/**
 * git with this folder only: no other repository from the shell, no replaced objects, and none of the
 * person's own rules for line ends or attributes.
 * @param {Run} run @param {string} root
 */
const gitIn =
  (run, root) =>
  (/** @type {string[]} */ ...args) =>
    run(
      "git",
      [
        "--no-replace-objects",
        ...["-c", "core.autocrlf=false", "-c", "core.attributesFile=/dev/null"],
        ...args,
      ],
      { cwd: root, env: { ...pick(["PATH", "HOME"]), LC_ALL: "C" } },
    );
/** @typedef {ReturnType<typeof gitIn>} Git */

/** The entries must be on record, and a person must not think that an open change is in the package.
 * @param {Git} git @returns {Promise<string>} the commit */
async function cleanCommit(git) {
  try {
    await git("ls-files", "--error-unmatch", POLICY_FILE);
    const changes = String(await git("status", "--porcelain", "--untracked-files=all")).trimEnd();
    if (changes) throw new Refusal(`These changes are not committed:\n${changes}`);
    return String(await git("rev-parse", "--verify", "HEAD^{commit}")).trim();
  } catch (error) {
    if (error instanceof Refusal) throw error;
    throw new Refusal(`git cannot say whether everything is committed: ${String(error)}`);
  }
}

/** @param {Buffer} content @param {string} id a hash in the format of this repository */
const isContentOf = (content, id) =>
  createHash(id.length === 64 ? "sha256" : "sha1")
    .update(`blob ${content.length}\0`)
    .update(content)
    .digest("hex") === id;

/**
 * Settings in `.git` can make git leave out or change files on the way, so each file is compared.
 * @param {Git} git @param {string} commit @param {string} folder
 */
async function compareWithCommit(git, commit, folder) {
  const entries = String(await git("ls-tree", "-r", "-z", commit))
    .split("\0")
    .filter(Boolean);
  const differing = await Promise.all(
    entries.map(async (entry) => {
      const [facts = "", path = ""] = entry.split("\t");
      const [mode = "", , id = ""] = facts.split(" ");
      if (!FILE_MODES.has(mode)) return `${path}: is a link or another repository`;
      const content = await readFile(join(folder, path)).catch(() => null);
      return content && isContentOf(content, id) ? null : `${path}: differs from the commit`;
    }),
  );
  const problems = differing.filter((one) => one !== null);
  if (problems.length > 0) throw new Refusal(problems.join("\n"));
}

/** @param {{ run: Run, git: Git, commit: string, folder: string }} request */
async function takeOut({ run, git, commit, folder }) {
  const archive = `${folder}.tar`;
  await git("archive", "--format=tar", `--output=${archive}`, commit);
  await mkdir(folder);
  await run("tar", ["-xf", archive, "-C", folder], { cwd: folder, env: pick(["PATH"]) });
  await compareWithCommit(git, commit, folder);
}

/**
 * Only what the lockfile names, from pnpm's store on this computer, whose files pnpm
 * checks by size and time. Nothing is downloaded, and no script of a package runs.
 * @param {Run} run @param {string} root @param {string} folder
 */
async function installLocked(run, root, folder) {
  const env = pick(["PATH", "HOME"]);
  try {
    // The store of the person's own settings. In another folder pnpm could choose another one.
    const store = String(await run("pnpm", ["store", "path"], { cwd: root, env: process.env }));
    const args = ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--prod=false"];
    const checks = ["--config.verify-store-integrity=true", "--config.side-effects-cache=false"];
    await run("pnpm", [...args, ...checks, "--store-dir", store.trim()], { cwd: folder, env });
  } catch (error) {
    const said = /** @type {{ stdout?: Buffer }} */ (error).stdout ?? "";
    throw new Refusal(
      `The packages of the lockfile cannot be installed. Try pnpm install --frozen-lockfile first.\n${String(said) || String(error)}`,
    );
  }
}

/** @param {Run} run @param {string} folder @param {string[]} args */
async function build(run, folder, args) {
  const env = { ...pick(["PATH", ...SETTINGS]), NODE_ENV: "production" };
  try {
    await run(process.execPath, ["scripts/build-release.mjs", ...args], { cwd: folder, env });
  } catch (error) {
    const { stderr = "" } = /** @type {{ stderr?: Buffer }} */ (error);
    throw new Refusal(String(stderr).trim() || String(error));
  }
  const output = join(folder, RELEASE_FOLDER);
  const [name, ...others] = (await readdir(output)).filter((one) => one.endsWith(".zip"));
  if (!name || others.length > 0) throw new Refusal("The build did not make exactly one package");
  return { name, content: await readFile(join(output, name)) };
}

/** @param {{ root: string, args: string[], work: string, signal: AbortSignal }} request */
async function makePackage({ root, args, work, signal }) {
  const run = commandsWith(signal);
  const git = gitIn(run, root);
  const commit = await cleanCommit(git);
  const folder = join(work, "luddy");
  await takeOut({ run, git, commit, folder });
  // The build asks again, with the commit's own check. This first look saves the installation.
  const { problems, leftOut } = await checkRelease({ root: folder, args, env: process.env });
  if (problems.length > 0) throw new Refusal(problems.join("\n"));
  await installLocked(run, root, folder);
  const { name, content } = await build(run, folder, args);

  const target = join(root, RELEASE_FOLDER, name);
  await mkdir(join(root, RELEASE_FOLDER), { recursive: true });
  await writeFile(`${target}.part`, content);
  await rename(`${target}.part`, target);
  const checksum = createHash("sha256").update(content).digest("hex");
  return [
    "Left out:",
    ...leftOut,
    `Package: ${target}`,
    `Commit: ${commit}`,
    `SHA-256: ${checksum}`,
  ];
}

/** @param {string} root @param {string[]} args @returns {Promise<number>} the exit code */
async function packageRelease(root, args) {
  await rm(join(root, RELEASE_FOLDER), { recursive: true, force: true });
  const signal = stopRequest(process);
  const work = await mkdtemp(join(tmpdir(), "luddy-release-"));
  try {
    console.log((await makePackage({ root, args, work, signal })).join("\n"));
    return 0;
  } catch (error) {
    console.error(refusal([error instanceof Refusal ? error.message : String(error)]));
    return 1;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

if (import.meta.main) process.exitCode = await packageRelease(ROOT, process.argv.slice(2));
