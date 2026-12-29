import { readdirSync, readFileSync } from "node:fs";
import { format } from "prettier";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json" with { type: "json" };
import budgets from "../.size-limit.json" with { type: "json" };

const FOLDER = new URL("../.github/workflows/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, FOLDER), "utf8");
const linesWith = (text: string, word: string) =>
  text.split("\n").filter((line) => line.includes(word));

/** The text of each job, by its name. Prettier has checked that the file is YAML. */
const jobsOf = (workflow: string): Record<string, string> =>
  Object.fromEntries(
    (workflow.split(/^jobs:\n/m)[1] ?? "")
      .split(/^(?= {2}[a-z0-9-]+:$)/m)
      .filter((job) => /^ {2}[a-z0-9-]+:$/m.test(job))
      .map((job) => [job.trim().split(":")[0] ?? "", job]),
  );
const commandsOf = (job = "") =>
  linesWith(job, "run: ").map((line) => line.split("run: ")[1]?.trim());

const INSTALL = "pnpm install --frozen-lockfile";
const BROWSERS = "pnpm browsers:install";

describe.each(readdirSync(FOLDER))("%s (NR-013, NR-123)", (name) => {
  const workflow = read(name);

  it("is YAML", async () => {
    await expect(format(workflow, { parser: "yaml" })).resolves.toBeTruthy();
  });

  it("only names scripts that exist", () => {
    const scripts = commandsOf(workflow)
      .filter((command) => command !== INSTALL)
      .map((command) => /^pnpm ([a-z0-9:-]+)( --pass-with-no-tests)?$/.exec(command ?? "")?.[1]);

    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((script) => !(String(script) in packageJson.scripts))).toEqual([]);
  });

  it("pins each action to a commit and names its version", () => {
    const actions = linesWith(workflow, "uses: ");

    expect(actions.length).toBeGreaterThan(0);
    for (const line of actions) expect(line).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });

  it("may only read, keeps no token and uses no secret", () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n\n/m);
    expect(workflow.match(/permissions:/g)).toHaveLength(1);
    expect(linesWith(workflow, "persist-credentials: false")).toHaveLength(
      linesWith(workflow, "checkout@").length,
    );
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toContain("pull_request_target");
  });

  it("uses Node 24 and a time limit in every job", () => {
    for (const job of Object.values(jobsOf(workflow))) {
      expect(job).toContain("node-version: 24\n");
      expect(job).toMatch(/timeout-minutes: \d+/);
    }
  });

  it("keeps the browser reports of a job that failed", () => {
    const withBrowser = Object.values(jobsOf(workflow)).filter((job) =>
      /pnpm test:(e2e|visual|perf)/.test(job),
    );

    expect(withBrowser.length).toBeGreaterThan(0);
    for (const job of withBrowser) {
      const upload = job.slice(job.indexOf("- name: Keep the reports"));
      expect(upload).toContain("if: failure()");
      expect(upload).toContain("actions/upload-artifact@");
      expect(upload).toMatch(/path: \|\n\s+playwright-report\n\s+test-results/);
    }
  });
});

describe("ci.yml", () => {
  const workflow = read("ci.yml");
  const jobs = jobsOf(workflow);

  it("runs every check of plan §3 on a pull request", () => {
    expect(workflow).toMatch(/^ {2}pull_request:/m);
    expect(
      Object.fromEntries(Object.entries(jobs).map(([name, job]) => [name, commandsOf(job)])),
    ).toEqual({
      quality: [
        INSTALL,
        "pnpm format:check",
        "pnpm lint",
        "pnpm typecheck",
        "pnpm tokens:check",
        "pnpm test:coverage",
        "pnpm size",
        "pnpm check:manifest",
      ],
      security: [INSTALL, "pnpm secrets:scan", "pnpm audit:deps"],
      e2e: [INSTALL, BROWSERS, "pnpm test:e2e"],
      "e2e-first-release": [INSTALL, BROWSERS, "pnpm test:e2e:first-release"],
      "e2e-116": [INSTALL, BROWSERS, "pnpm test:e2e:116"],
      // T-077 and T-074 remove the option when their first tests exist.
      visual: [INSTALL, BROWSERS, "pnpm test:visual"],
      performance: [INSTALL, BROWSERS, "pnpm test:perf"],
      lighthouse: [INSTALL, BROWSERS, "pnpm test:lighthouse"],
    });
  });

  it("tests the first release without its three optional parts, with the marker session", () => {
    const script =
      packageJson.scripts["test:e2e:first-release" as keyof typeof packageJson.scripts];

    for (const part of ["LUDDY_IN_PAGE=off", "LUDDY_GEMINI=off", "LUDDY_SEARCH_SERVICES=none"]) {
      expect(script).toContain(`${part} `);
    }
    expect(script).toMatch(/pnpm build:e2e && playwright test .*\bmarkers\b/);
    // Both features are part of the first release (T-084, T-086).
    expect(script).toMatch(/ summary( |$)/);
    expect(script).toMatch(/ findings( |$)/);
  });

  it("gives the secret scan the full history", () => {
    expect(jobs.security).toContain("fetch-depth: 0");
  });

  it("switches off nothing", () => {
    expect(Object.keys(jobs).filter((name) => /^ {4}if:/m.test(jobs[name] ?? ""))).toEqual([]);
  });
});

describe("nightly.yml", () => {
  const workflow = read("nightly.yml");

  it("runs the long job every day and by hand", () => {
    expect(workflow).toMatch(/^ {2}schedule:\n {4}- cron: "\d+ \d+ \* \* \*"/m);
    expect(workflow).toMatch(/^ {2}workflow_dispatch:/m);
    expect(workflow).not.toContain("pull_request");
    expect(commandsOf(jobsOf(workflow)["long-job"])).toEqual([
      INSTALL,
      BROWSERS,
      "pnpm test:e2e:nightly",
    ]);
  });
});

describe("size budgets (architecture §8)", () => {
  it("limits every packaged script and style, gzipped", () => {
    const limits = Object.fromEntries(budgets.map(({ name, limit }) => [name, limit]));

    expect(limits).toEqual({
      "Trigger script": "25 kB",
      "Card script": "150 kB",
      "Service worker": "120 kB",
      "Side panel JS": "300 kB",
      "Side panel CSS": "50 kB",
      "App page JS": "300 kB",
      "App page CSS": "50 kB",
    });
    expect(budgets.every(({ gzip }) => gzip)).toBe(true);
  });
});
