/**
 * R-035 with the real command. It runs in a temporary copy of the project, because no test may write
 * an approval into the real `release/policy.json`.
 */
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import packageJson from "../package.json" with { type: "json" };
import { copyProject } from "../tests/setup/project-copy";
import { packageProblems } from "./build-release.mjs";
import { placePackage } from "./package-release.mjs";

const BUILD_LIMIT_MS = 120_000;
const COMMAND_LIMIT_MS = 30_000;
const PROJECT = process.cwd();
/** Below the home folder: where the command builds. */
const PLACE = ".cache/luddy-release";
const { PATH, HOME } = process.env;
const ENV = { LUDDY_PRIVACY_POLICY_URL: "https://policy.luddy.madeup/privacy" };
const DECISION = {
  name: "Made-up Person",
  date: "2020-01-01",
  decision: "approved",
  channels: ["beta"],
  evidence: "made-up-file.md",
};
const APPROVED = [
  { id: "R1", ...DECISION },
  { id: "R6", ...DECISION, services: ["openai", "anthropic", "compatible", "ollama"] },
];

/** Stands only where git does not show it: in ignored files, and in changes that it was told to hide. */
const HIDDEN = "zq-hidden";
const TEXT_FILE = "src/shared/i18n/en/common.ts";
const LISTED_FILE = "public/zq-listed.txt";
const POLICY = "release/policy.json";
const CHECK = "scripts/check-release.mjs";

let copy = "";
/** Outside the copy, because its `node_modules` would lie above them. */
let homes = "";
const packageOf = (channel: string) =>
  join(copy, `.output/release/luddy-${packageJson.version}-${channel}.zip`);
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@luddy.invalid", ...args], {
    cwd: copy,
    encoding: "utf8",
  });
const write = (name: string, text: string) => writeFileSync(join(copy, name), text);
const read = (name: string) => readFileSync(join(copy, name), "utf8");

function commit(entries: object[]): void {
  write(POLICY, JSON.stringify({ entries }));
  git("add", "--all");
  git("commit", "--quiet", "--allow-empty", "--no-verify", "--message", "made-up state");
}

/** pnpm keeps a store for each disk, and the temporary folder can be on another one. */
const STORE = execFileSync("pnpm", ["store", "path"], { encoding: "utf8" }).trim();

type Outcome = Readonly<{ code: number; said: string }>;
async function run(
  args: string[],
  env: Record<string, string> = ENV,
  script = "package-release",
): Promise<Outcome> {
  try {
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      [`scripts/${script}.mjs`, ...args],
      { cwd: copy, env: { PATH, HOME, npm_config_store_dir: STORE, ...env } },
    );
    return { code: 0, said: stdout + stderr };
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
    return { code, said: stdout + stderr };
  }
}

/** Everything that a computer can hold beside the commit without `git status` naming it. */
function hideThings(): void {
  // WXT reads this file after the check has run.
  const parts = ["LUDDY_IN_PAGE=on", "LUDDY_GEMINI=on", "LUDDY_SEARCH_SERVICES=tavily"];
  write(".env", parts.join("\n"));
  mkdirSync(join(copy, "public/build"));
  for (const name of ["debug.log", "build/old.js", "mine.txt"]) write(`public/${name}`, HIDDEN);
  appendFileSync(join(copy, ".git/info/exclude"), "\npublic/mine.txt\n");
  git("update-index", "--assume-unchanged", TEXT_FILE);
  git("update-index", "--skip-worktree", LISTED_FILE);
  write(TEXT_FILE, read(TEXT_FILE).replace('"Saved."', `"${HIDDEN}"`));
  write(LISTED_FILE, HIDDEN);
}
function showThings(): void {
  for (const name of [".env", "public/debug.log", "public/build", "public/mine.txt"]) {
    rmSync(join(copy, name), { recursive: true });
  }
  git("update-index", "--no-assume-unchanged", TEXT_FILE);
  git("update-index", "--no-skip-worktree", LISTED_FILE);
  git("checkout", "--quiet", "--", TEXT_FILE, LISTED_FILE);
}

/** The installed packages, one of which somebody has changed by hand. */
function changePackage(): void {
  const [own, original] = [join(copy, "node_modules"), join(PROJECT, "node_modules")];
  rmSync(own);
  mkdirSync(own);
  for (const name of readdirSync(original)) {
    if (name !== "clsx") symlinkSync(join(original, name), join(own, name));
  }
  cpSync(join(original, "clsx"), join(own, "clsx"), { recursive: true, dereference: true });
  // A new file: the one that was copied may be a second name of a file in pnpm's store.
  rmSync(join(own, "clsx/dist/clsx.mjs"));
  write(
    "node_modules/clsx/dist/clsx.mjs",
    `export const clsx = () => "${HIDDEN}"; export default clsx;`,
  );
}

beforeAll(() => {
  copy = mkdtempSync(join(tmpdir(), "luddy-package-"));
  homes = mkdtempSync(join(tmpdir(), "luddy-homes-"));
  copyProject(copy);
  // Without it a build would take one from a folder above.
  cpSync(join(PROJECT, "tsconfig.json"), join(copy, "tsconfig.json"));
  mkdirSync(join(copy, ".output"));
  // As in the project, whose `node_modules` is a folder. Here it can be a link.
  write(".gitignore", `${readFileSync(join(PROJECT, ".gitignore"), "utf8")}\nnode_modules\n`);
  write(LISTED_FILE, "listed");
  git("init", "--quiet");
  commit(APPROVED);
});
afterAll(() => {
  for (const folder of [copy, homes]) rmSync(folder, { recursive: true, force: true });
});

describe("a package", { timeout: COMMAND_LIMIT_MS }, () => {
  let outcome: Outcome;
  let names: string[] = [];
  let texts = "";
  beforeAll(async () => {
    changePackage();
    hideThings();
    expect(git("status", "--porcelain")).toBe("");
    outcome = await run(["--channel", "beta"], { ...ENV, NODE_ENV: "development" });
    showThings();
    if (!existsSync(packageOf("beta"))) return;
    names = execFileSync("unzip", ["-Z1", packageOf("beta")], { encoding: "utf8" }).split("\n");
    texts = execFileSync("unzip", ["-p", packageOf("beta")], {
      encoding: "latin1",
      maxBuffer: 100_000_000,
    });
  }, BUILD_LIMIT_MS);

  it("is made with the approvals, and the output lists what was left out", () => {
    expect(outcome.said).toMatch(/Gemini.*Q7[^]*Search service.*Q8[^]*In-page mode.*C1/);
    expect(outcome.code).toBe(0);
    expect(names).toEqual(expect.arrayContaining(["manifest.json", "background.js", "app.html"]));
    expect(texts).toContain(`"version_name":"${packageJson.version} (beta)"`);
    expect(texts).toContain(ENV.LUDDY_PRIVACY_POLICY_URL);
  });

  it("names its commit and its checksum", () => {
    const sum = createHash("sha256")
      .update(readFileSync(packageOf("beta")))
      .digest("hex");
    expect(outcome.said).toContain(`Commit: ${git("rev-parse", "HEAD").trim()}`);
    expect(outcome.said).toContain(`SHA-256: ${sum}`);
  });

  it("holds only the allowed parts, whatever a .env file asks for", () => {
    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((name) => /(trigger|card|font)\.js$/.test(name))).toEqual([]);
    expect(texts).not.toMatch(/registerContentScripts|generativelanguage|Tavily|tavily\.com/);
  });

  it("holds no draft of the privacy policy, but the address of the real one", () => {
    expect(names.length).toBeGreaterThan(5);
    expect(names).not.toContain("privacy-draft.html");
    expect(texts).not.toContain("This is a draft, not the final policy");
  });

  it("holds no file that git ignores", () => {
    expect(names).toContain("zq-listed.txt");
    expect(names.filter((name) => /debug\.log|old\.js|mine\.txt/.test(name))).toEqual([]);
  });

  it("holds the committed text of files whose changes are hidden from git", () => {
    expect(texts).toContain("listed");
    expect(texts).toContain("Saved.");
  });

  it("holds the packages of the lockfile, not a changed one from this computer", () => {
    expect(texts.length).toBeGreaterThan(1_000);
    expect(texts).not.toContain(`"${HIDDEN}"`);
    expect(texts).not.toContain(`\`${HIDDEN}\``);
  });

  it("holds the production code of React, whatever the shell says", () => {
    expect(texts.length).toBeGreaterThan(1_000);
    expect(texts).not.toMatch(/Each child in a list should have a unique|jsxDEV/);
  });

  it("goes away with the next refusal, so no old package looks like a new one", async () => {
    commit([]);
    const refused = await run(["--channel", "beta"]);
    commit(APPROVED);

    expect(names.length).toBeGreaterThan(5);
    expect(refused.code).toBe(1);
    expect(existsSync(packageOf("beta"))).toBe(false);
  });
});

describe("a command that is told to stop", { timeout: COMMAND_LIMIT_MS }, () => {
  /** Stops the command as soon as it installs, and returns what then lies in its private place. */
  const stopWhileInstalling = async (path = PATH) => {
    const home = mkdtempSync(join(homes, "stop-"));
    const place = join(home, PLACE);
    const env = { PATH: path, HOME: home, npm_config_store_dir: STORE, ...ENV };
    const args = ["scripts/package-release.mjs", "--channel", "beta"];
    const command = spawn(process.execPath, args, { cwd: copy, env, stdio: "ignore" });
    const ended = once(command, "exit");
    onTestFinished(() => void command.kill("SIGKILL"));
    const isInstalling = () =>
      existsSync(place) &&
      readdirSync(place).some((name) => existsSync(join(place, name, "luddy/node_modules")));
    await vi.waitFor(() => expect(isInstalling()).toBe(true), { timeout: COMMAND_LIMIT_MS / 2 });
    command.kill("SIGTERM");

    expect(await ended).toEqual([1, null]);
    return readdirSync(place);
  };

  it("leaves no package and no folder behind", async () => {
    expect(await stopWhileInstalling()).toEqual([]);
    expect(existsSync(join(copy, ".output/release"))).toBe(false);
  });

  it("waits for a program that still writes while it ends", async () => {
    const programs = join(copy, ".output/programs");
    mkdirSync(programs);
    const slowPnpm = `#!${process.execPath}
      import fs from "node:fs";
      if (process.argv[2] === "store") { console.log("/made-up"); process.exit(0); }
      const folder = process.cwd() + "/node_modules/late";
      process.on("SIGTERM", () => setTimeout(() => {
        fs.mkdirSync(folder, { recursive: true });
        process.exit(1);
      }, 500));
      fs.mkdirSync(process.cwd() + "/node_modules");
      setInterval(() => {}, 1_000);`;
    writeFileSync(join(programs, "pnpm"), slowPnpm, { mode: 0o755 });

    expect(await stopWhileInstalling(`${programs}${delimiter}${PATH}`)).toEqual([]);
  });
});

describe("the last step", () => {
  const placeIn = (folder: string, throwIfAborted: () => void) =>
    placePackage({
      folder: join(folder, "release"),
      name: "made-up.zip",
      content: Buffer.from("made up"),
      signal: { throwIfAborted },
    });
  const stopAt = (time: number) => {
    let looks = 0;
    return () => {
      looks += 1;
      if (looks === time) throw new Error("stopped");
    };
  };

  it.each([
    ["before the file is written", 1],
    ["before the file gets its name", 2],
  ])("a stop %s leaves nothing", async (_, time) => {
    const folder = mkdtempSync(join(copy, ".output-"));
    await expect(placeIn(folder, stopAt(time))).rejects.toThrow("stopped");
    expect(existsSync(join(folder, "release"))).toBe(false);
    rmSync(folder, { recursive: true });
  });

  it("without a stop the package is there, alone", async () => {
    const folder = mkdtempSync(join(copy, ".output-"));
    await placeIn(folder, () => undefined);
    expect(readdirSync(join(folder, "release"))).toEqual(["made-up.zip"]);
    rmSync(folder, { recursive: true });
  });
});

describe("two runs at once", { timeout: BUILD_LIMIT_MS }, () => {
  /** A run that stands still while it installs. */
  const startStandingRun = async () => {
    const [home, programs] = ["home-", "programs-"].map((name) =>
      mkdtempSync(join(homes, name)),
    ) as [string, string];
    const standing = `#!${process.execPath}
      import fs from "node:fs";
      if (process.argv[2] === "store") { console.log("/made-up"); process.exit(0); }
      fs.writeFileSync(${JSON.stringify(join(home, "stands"))}, String(process.pid));
      setInterval(() => {}, 1_000);`;
    writeFileSync(join(programs, "pnpm"), standing, { mode: 0o755 });
    const command = spawn(process.execPath, ["scripts/package-release.mjs", "--channel", "beta"], {
      ...{ cwd: copy, stdio: "ignore" },
      env: { PATH: `${programs}${delimiter}${PATH}`, HOME: home, ...ENV },
    });
    const ended = once(command, "exit");
    onTestFinished(() => void command.kill("SIGKILL"));
    const stands = join(home, "stands");
    await vi.waitFor(() => expect(existsSync(stands)).toBe(true), { timeout: COMMAND_LIMIT_MS });
    const standingId = Number(readFileSync(stands, "utf8"));
    onTestFinished(() => void process.kill(standingId, "SIGKILL"));
    return { command, ended };
  };

  it("the second one refuses and touches nothing; a killed one blocks nobody", async () => {
    const first = await startStandingRun();
    const kept = join(copy, ".output/release/kept.zip");
    mkdirSync(join(copy, ".output/release"), { recursive: true });
    writeFileSync(kept, "");
    const second = await run(["--channel", "beta"]);
    expect(second.said).toContain("Another pnpm release:package is running");
    expect(second.code).toBe(1);
    expect(existsSync(kept)).toBe(true);

    first.command.kill("SIGKILL");
    await first.ended;
    // The program that the killed run had started goes on, as it would in earnest.
    const third = await run(["--channel", "public"]);
    expect(third.said).toContain("R1: ");
    expect(existsSync(kept)).toBe(false);
  });
});

describe("files above the build folder", { timeout: BUILD_LIMIT_MS }, () => {
  /** A home of its own. The build folder is in its cache. */
  const buildIn = async (home: string) => {
    const outcome = await run(["--channel", "beta"], { ...ENV, HOME: home });
    expect(outcome.said).toContain("SHA-256: ");
    expect(outcome.said).toContain(`Packages from: ${STORE}`);
    return /SHA-256: (\w+)/.exec(outcome.said)?.[1];
  };

  it("change nothing: the same commit gives the same package", async () => {
    const [clean, hostile] = ["clean-", "hostile-"].map((name) =>
      mkdtempSync(join(homes, name)),
    ) as [string, string];
    const cache = join(hostile, ".cache");
    const place = join(hostile, PLACE);
    mkdirSync(place, { recursive: true });
    for (const folder of [hostile, cache, place]) {
      for (const name of [".gitignore", ".rgignore"]) {
        writeFileSync(join(folder, name), "*.html\n*.tsx\n*.ts\n");
      }
      writeFileSync(join(folder, "postcss.config.mjs"), "throw new Error('from above');");
      writeFileSync(join(folder, ".browserslistrc"), "ie 11");
      writeFileSync(join(folder, "tsconfig.json"), '{"compilerOptions":{"target":"es5"}}');
      writeFileSync(join(folder, ".env"), "LUDDY_GEMINI=on");
      writeFileSync(join(folder, ".wxtrc"), "outDir=elsewhere");
    }
    mkdirSync(join(hostile, ".config/git"), { recursive: true });
    writeFileSync(join(hostile, ".config/git/ignore"), "*.html\n*.tsx\n");

    expect(await buildIn(hostile)).toBe(await buildIn(clean));
  });

  it("a file that no boundary stops is named, and there is no package", async () => {
    const home = mkdtempSync(join(homes, "ignoring-"));
    writeFileSync(join(home, ".ignore"), "*.tsx\n");
    const { code, said } = await run(["--channel", "beta"], { ...ENV, HOME: home });
    expect(said).toContain(join(home, ".ignore"));
    expect(code).toBe(1);
    expect(existsSync(join(copy, ".output/release"))).toBe(false);
  });

  it("a file above the real place of a linked cache is named too", async () => {
    const [home, elsewhere] = ["linked-", "elsewhere-"].map((name) =>
      mkdtempSync(join(homes, name)),
    ) as [string, string];
    mkdirSync(join(elsewhere, "cache"));
    symlinkSync(join(elsewhere, "cache"), join(home, ".cache"));
    writeFileSync(join(elsewhere, ".ignore"), "*.tsx\n");
    const { code, said } = await run(["--channel", "beta"], { ...ENV, HOME: home });
    expect(said).toContain(join(elsewhere, ".ignore"));
    expect(code).toBe(1);
    expect(existsSync(packageOf("beta"))).toBe(false);
  });

  it("a folder of packages above is named: Vite and Tailwind would take one from there", async () => {
    const home = mkdtempSync(join(homes, "packages-"));
    const above = join(home, "node_modules");
    mkdirSync(above);
    const { code, said } = await run(["--channel", "beta"], { ...ENV, HOME: home });
    expect(said).toContain(above);
    expect(code).toBe(1);
    expect(existsSync(packageOf("beta"))).toBe(false);
  });

  it("a package that only a folder above holds is not loaded", async () => {
    const folder = mkdtempSync(join(copy, ".output/above-"));
    const inner = join(folder, "luddy");
    for (const [place, name] of [
      [folder, "zq-above"],
      [inner, "zq-own"],
    ] as const) {
      mkdirSync(join(place, "node_modules", name), { recursive: true });
      writeFileSync(join(place, "node_modules", name, "index.js"), "console.log('loaded')");
    }
    const load = (code: string) =>
      promisify(execFile)(
        process.execPath,
        ["--import", pathToFileURL(join(copy, "scripts/stay-inside.mjs")).href, "-e", code],
        { cwd: inner, env: { PATH } },
      );
    expect((await load(`require("zq-own"); require("node:fs")`)).stdout).toBe("loaded\n");
    for (const code of [`require("zq-above")`, `import("zq-above")`]) {
      await expect(load(code)).rejects.toMatchObject({
        stdout: "",
        stderr: expect.stringContaining("lies outside the build folder") as string,
      });
    }
  });
});

describe("no package", { timeout: COMMAND_LIMIT_MS }, () => {
  async function expectRefusal(
    word: string,
    { channel = "beta", env = ENV, script = "package-release" }: Partial<Request> = {},
  ) {
    const { code, said } = await run(["--channel", channel], env, script);
    expect(said).toContain(word);
    expect(code).toBe(1);
    expect(existsSync(join(copy, ".output/release"))).toBe(false);
  }
  type Request = Readonly<{ channel: string; env: Record<string, string>; script: string }>;

  it("for a channel that the approval does not cover", () =>
    expectRefusal("R1: ", { channel: "public" }));

  it("without the address of the privacy policy", () =>
    expectRefusal("LUDDY_PRIVACY_POLICY_URL", { env: {} }));

  it("with a part that is asked for and not approved", () =>
    expectRefusal("Q7: ", { env: { ...ENV, LUDDY_GEMINI: "on" } }));

  it("from a policy that is not committed", async () => {
    commit([]);
    write(POLICY, JSON.stringify({ entries: APPROVED }));
    await expectRefusal(POLICY);
    commit(APPROVED);
  });

  it("from code that is not committed", async () => {
    write("src/new-file.ts", "");
    await expectRefusal("src/new-file.ts");
    rmSync(join(copy, "src/new-file.ts"));
  });

  it("from a folder without a repository", async () => {
    const kept = `${copy}-git`;
    renameSync(join(copy, ".git"), kept);
    await expectRefusal("git").finally(() => renameSync(kept, join(copy, ".git")));
  });

  it("from a policy whose change is hidden from git", async () => {
    commit([]);
    git("update-index", "--assume-unchanged", POLICY);
    write(POLICY, JSON.stringify({ entries: APPROVED }));
    await expectRefusal("R1: ").finally(() => {
      git("update-index", "--no-assume-unchanged", POLICY);
      commit(APPROVED);
    });
  });

  it(
    "with a check whose change is hidden from git",
    async () => {
      commit([]);
      const text = read(CHECK);
      git("update-index", "--assume-unchanged", CHECK);
      write(CHECK, text.replace('const NEEDED_BY_ALL = ["R1", "R6"]', "const NEEDED_BY_ALL = []"));
      expect(read(CHECK)).not.toBe(text);
      await expectRefusal("R1: ").finally(() => {
        write(CHECK, text);
        git("update-index", "--no-assume-unchanged", CHECK);
        commit(APPROVED);
      });
    },
    BUILD_LIMIT_MS,
  );

  it("if git would leave out a file of the commit", async () => {
    const attributes = ".git/info/attributes";
    write(attributes, `${LISTED_FILE} export-ignore\n`);
    await expectRefusal(LISTED_FILE).finally(() => rmSync(join(copy, attributes)));
  });

  it("if the lockfile does not fit", async () => {
    const text = read("package.json");
    write(
      "package.json",
      text.replace('"dependencies": {', '"dependencies": { "zq-made-up": "1.0.0",'),
    );
    commit(APPROVED);
    await expectRefusal("lockfile").finally(() => {
      write("package.json", text);
      commit(APPROVED);
    });
  });

  it("from the building step alone, in the project itself", () =>
    expectRefusal("Only pnpm release:package makes a package", { script: "build-release" }));

  it("from the building step alone, in a copy without a repository", async () => {
    const kept = `${copy}-git`;
    renameSync(join(copy, ".git"), kept);
    await expectRefusal("Only pnpm release:package makes a package", {
      script: "build-release",
    }).finally(() => renameSync(kept, join(copy, ".git")));
  });

  it("a build for a channel asks for the approvals too", async () => {
    commit([]);
    const build = `import { build } from "wxt"; await build({ mode: "production" });`;
    const env = { ...ENV, LUDDY_CHANNEL: "public", PATH: process.env.PATH ?? "" };
    const made = promisify(execFile)(process.execPath, ["--input-type=module", "-e", build], {
      cwd: copy,
      env,
    });
    await expect(made).rejects.toMatchObject({ stderr: expect.stringContaining("R1: ") as string });
    expect(existsSync(join(copy, ".output/production/chrome-mv3/background.js"))).toBe(false);
    commit(APPROVED);
  });
});

describe("packageProblems", () => {
  const settings = {
    mode: "production",
    channel: "public",
    parts: { searchServices: [], gemini: false, inPage: false },
    privacyPolicyUrl: ENV.LUDDY_PRIVACY_POLICY_URL,
  } as const;
  const problemsWith = (file: string, text: string, parts = {}) =>
    packageProblems([{ file, text }], { ...settings, parts: { ...settings.parts, ...parts } });

  it.each([
    ["Gemini's address", "background.js", "https://generativelanguage.googleapis.com"],
    ["the search service", "chunks/app.js", "Tavily"],
    ["the script for LinkedIn's page", "trigger.js", ""],
    ["the card", "card.js", ""],
    ["a registration of scripts", "background.js", "chrome.scripting.registerContentScripts"],
    ["remote code", "background.js", 'import("https://cdn.invalid/a.js")'],
    ["the draft of the privacy policy", "privacy-draft.html", ""],
    ["the draft under another name", "policy.html", "This is a draft, not the final policy."],
    ["the mark of a development build", "manifest.json", "development build, not for release"],
  ])("finds %s", (_name, file, text) => {
    expect(problemsWith(file, text)).toHaveLength(1);
  });

  it("lets a part through that the settings hold", () => {
    expect(problemsWith("background.js", "generativelanguage", { gemini: true })).toEqual([]);
    expect(problemsWith("background.js", "nothing")).toEqual([]);
  });
});
