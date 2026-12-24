/**
 * Makes the package for the Chrome Web Store (R-035). It takes one commit out of git into a new
 * folder in the user's own cache, installs there exactly what the lockfile names, and lets the commit's own
 * `build-release.mjs` check and build. So nothing that lies only on this computer can get in: ignored
 * files, changes that git was told to hide, changed packages, files in the folders above, or settings
 * of the shell. After any refusal there is no package, not even an older one. Only a run that finds
 * another one at work changes nothing.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {
  checkRelease,
  COMMIT_VARIABLE,
  POLICY_FILE,
  refusal,
  RELEASE_FOLDER,
} from "./check-release.mjs";
import { stopRequest } from "./dev.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
/** Below the home folder. In the system's temporary folder everybody can put files. */
const PLACE = ".cache/luddy-release";
const LOCK_FILE = ".output/release.lock";
/** What SQLite says when another program holds the file. */
const IS_LOCKED = 5;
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

/**
 * Tailwind obeys the ignore files of all folders above. A repository stops it from reading
 * `.gitignore` files there, but nothing stops it from reading `.ignore` files. Vite and Tailwind also
 * take a package from a `node_modules` above, with a search that `stay-inside.mjs` does not see.
 * @param {string} work
 */
async function closeOff(work) {
  await mkdir(join(work, ".git"));
  /** @param {string} folder @returns {string[]} */
  const above = (folder) =>
    dirname(folder) === folder ? [folder] : [folder, ...above(dirname(folder))];
  const found = above(work)
    .flatMap((folder) => [join(folder, ".ignore"), join(folder, "node_modules")])
    .filter((file) => existsSync(file));
  if (found.length > 0) {
    throw new Refusal(`This can change what is in the package. Move it away:\n${found.join("\n")}`);
  }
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
 * @returns {Promise<string>} the store
 */
async function installLocked(run, root, folder) {
  const env = pick(["PATH", "HOME"]);
  try {
    // The store of the person's own settings. In another folder pnpm could choose another one.
    const said = await run("pnpm", ["store", "path"], { cwd: root, env: process.env });
    const store = String(said).trim();
    const args = ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--prod=false"];
    const checks = ["--config.verify-store-integrity=true", "--config.side-effects-cache=false"];
    await run("pnpm", [...args, ...checks, "--store-dir", store], { cwd: folder, env });
    return store;
  } catch (error) {
    const said = /** @type {{ stdout?: Buffer }} */ (error).stdout ?? "";
    throw new Refusal(
      `The packages of the lockfile cannot be installed. Try pnpm install --frozen-lockfile first.\n${String(said) || String(error)}`,
    );
  }
}

/**
 * With an empty home, because some programs look for settings there.
 * @param {{ run: Run, folder: string, home: string, commit: string, args: string[] }} request
 */
async function build({ run, folder, home, commit, args }) {
  const own = { HOME: home, XDG_CONFIG_HOME: home, NODE_ENV: "production" };
  const env = { ...pick(["PATH", ...SETTINGS]), ...own, [COMMIT_VARIABLE]: commit };
  const boundary = pathToFileURL(join(folder, "scripts/stay-inside.mjs")).href;
  const command = ["--import", boundary, "scripts/build-release.mjs", ...args];
  try {
    await run(process.execPath, command, { cwd: folder, env });
  } catch (error) {
    const { stderr = "" } = /** @type {{ stderr?: Buffer }} */ (error);
    throw new Refusal(String(stderr).trim() || String(error));
  }
  const output = join(folder, RELEASE_FOLDER);
  const [name, ...others] = (await readdir(output)).filter((one) => one.endsWith(".zip"));
  if (!name || others.length > 0) throw new Refusal("The build did not make exactly one package");
  return { name, content: await readFile(join(output, name)) };
}

/**
 * The last program has ended by now, so nothing else would notice a stop.
 * @param {{ folder: string, name: string, content: Buffer,
 *   signal: Pick<AbortSignal, "throwIfAborted"> }} request
 */
export async function placePackage({ folder, name, content, signal }) {
  const target = join(folder, name);
  try {
    signal.throwIfAborted();
    await mkdir(folder, { recursive: true });
    await writeFile(`${target}.part`, content);
    signal.throwIfAborted();
    await rename(`${target}.part`, target);
    return target;
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}

/** @param {{ root: string, args: string[], work: string, signal: AbortSignal }} request */
async function makePackage({ root, args, work, signal }) {
  const run = commandsWith(signal);
  const git = gitIn(run, root);
  const commit = await cleanCommit(git);
  const [folder, home] = [join(work, "luddy"), join(work, "home")];
  await mkdir(home);
  await closeOff(work);
  await takeOut({ run, git, commit, folder });
  // The build asks again, with the commit's own check. This first look saves the installation.
  const { problems, leftOut } = await checkRelease({ root: folder, args, env: process.env });
  if (problems.length > 0) throw new Refusal(problems.join("\n"));
  const store = await installLocked(run, root, folder);
  const { name, content } = await build({ run, folder, home, commit, args });

  const target = await placePackage({ folder: join(root, RELEASE_FOLDER), name, content, signal });
  const checksum = createHash("sha256").update(content).digest("hex");
  return [
    "Left out:",
    ...leftOut,
    `Package: ${target}`,
    `Commit: ${commit}`,
    `Packages from: ${store}`,
    `SHA-256: ${checksum}`,
  ];
}

/**
 * One run at a time. The system itself gives the lock back when the program ends, also after a kill.
 * @param {string} root
 */
async function lock(root) {
  const file = join(root, LOCK_FILE);
  await mkdir(dirname(file), { recursive: true });
  const holder = new DatabaseSync(file);
  try {
    holder.exec("BEGIN EXCLUSIVE");
    return holder;
  } catch (error) {
    holder.close();
    if (/** @type {{ errcode?: number }} */ (error).errcode === IS_LOCKED) return null;
    throw error;
  }
}

/** @param {string} root @param {string[]} args @returns {Promise<number>} the exit code */
async function packageRelease(root, args) {
  const held = await lock(root);
  if (!held) {
    console.error(refusal(["Another pnpm release:package is running for this folder"]));
    return 1;
  }
  try {
    return await packageAlone(root, args);
  } finally {
    held.close();
  }
}

/** @param {string} root @param {string[]} args @returns {Promise<number>} the exit code */
async function packageAlone(root, args) {
  await rm(join(root, RELEASE_FOLDER), { recursive: true, force: true });
  const signal = stopRequest(process);
  const named = join(homedir(), PLACE);
  await mkdir(named, { recursive: true, mode: 0o700 });
  // The home folder or the cache may be a link. Tailwind goes up from the real place.
  const place = await realpath(named);
  const work = await mkdtemp(join(place, "build-"));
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
