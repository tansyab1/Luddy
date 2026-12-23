import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json" with { type: "json" };
import budgets from "../.size-limit.json" with { type: "json" };

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/ci.yml");
const linesWith = (word: string) => workflow.split("\n").filter((line) => line.includes(word));

describe("CI workflow (NR-013, NR-123)", () => {
  it("runs every check of plan §3 on a pull request", () => {
    const steps = linesWith("run: ").map((line) => line.split("run: ")[1]?.trim());

    expect(workflow).toMatch(/^ {2}pull_request:/m);
    expect(steps).toEqual([
      "pnpm install --frozen-lockfile",
      "pnpm format:check",
      "pnpm lint",
      "pnpm typecheck",
      "pnpm tokens:check",
      "pnpm test:coverage",
      "pnpm size",
      "pnpm check:manifest",
      "pnpm install --frozen-lockfile",
      "pnpm secrets:scan",
      "pnpm audit:deps",
    ]);
  });

  it("only names scripts that exist", () => {
    const scripts = [...workflow.matchAll(/run: pnpm ([a-z:]+)$/gm)].map(([, name]) => name);

    expect(scripts.filter((name) => !(String(name) in packageJson.scripts))).toEqual([]);
  });

  it("pins each action to a commit and names its version", () => {
    const actions = linesWith("uses: ");

    expect(actions.length).toBeGreaterThan(0);
    for (const line of actions) expect(line).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });

  it("may only read, keeps no token and uses no secret", () => {
    expect(workflow).toMatch(/^permissions:\n {2}contents: read\n\n/m);
    expect(workflow.match(/permissions:/g)).toHaveLength(1);
    expect(linesWith("persist-credentials: false")).toHaveLength(linesWith("checkout@").length);
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toContain("pull_request_target");
  });

  it("uses Node 24 and gives the secret scan the full history", () => {
    expect(linesWith("node-version: ").map((line) => line.trim())).toEqual([
      "node-version: 24",
      "node-version: 24",
    ]);
    expect(workflow.split("  security:")[1]).toContain("fetch-depth: 0");
  });
});

describe("size budgets (architecture §8)", () => {
  it("limits every packaged script and style, gzipped", () => {
    const limits = Object.fromEntries(budgets.map(({ name, limit }) => [name, limit]));

    expect(limits).toEqual({
      "Trigger script": "25 kB",
      "Card script": "150 kB",
      "Font script": "200 kB",
      "Service worker": "120 kB",
      "Side panel JS": "300 kB",
      "Side panel CSS": "50 kB",
      "App page JS": "300 kB",
      "App page CSS": "50 kB",
    });
    expect(budgets.every(({ gzip }) => gzip)).toBe(true);
  });
});
