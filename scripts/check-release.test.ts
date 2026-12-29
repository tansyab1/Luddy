/** R-035: any doubt about an approval means no package. Every policy here lives in a temporary folder. */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PROVIDER_TYPES } from "../src/shared/messaging/errors";
import {
  assertReleasable,
  assertReleaseFolder,
  checkRelease,
  main,
  POLICY_FILE,
  PROVIDERS_IN_EVERY_BUILD,
  WORK_FOLDER,
} from "./check-release.mjs";

const TODAY = "2030-06-15";
/** No such ending exists, so nobody owns the address. The check only knows names, not all endings. */
const POLICY_ADDRESS = "https://policy.luddy.madeup/privacy";
const ENV = { LUDDY_PRIVACY_POLICY_URL: POLICY_ADDRESS };

type Fields = Record<string, unknown>;
const entry = (id: string, change: Fields = {}): Fields => ({
  id,
  name: "Made-up Person",
  date: "2030-06-01",
  decision: "approved",
  channels: ["beta", "public"],
  evidence: "made-up-file.md",
  ...(id === "R6" && { services: ["openai", "anthropic", "gemini", "compatible", "ollama"] }),
  ...change,
});
const without = (one: Fields, field: string): Fields =>
  Object.fromEntries(Object.entries(one).filter(([name]) => name !== field));
const policyOf = (...entries: Fields[]) => JSON.stringify({ entries }, null, 2);
const APPROVED = policyOf(entry("R1"), entry("R6"));

let folder = "";
let count = 0;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "luddy-policy-"));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

/** A folder with this policy file, or with none. */
async function projectWith(policy: string | null): Promise<string> {
  const root = join(folder, String((count += 1)));
  await mkdir(join(root, "release"), { recursive: true });
  if (policy !== null) await writeFile(join(root, POLICY_FILE), policy);
  return root;
}

type Case = Readonly<{ args?: string[]; env?: Record<string, string>; channel?: string }>;
async function check(policy: string | null, { args, env = ENV, channel = "public" }: Case = {}) {
  const root = await projectWith(policy);
  return checkRelease({ root, args: args ?? ["--channel", channel], env, today: TODAY });
}
const problemsOf = async (policy: string | null, options?: Case) =>
  (await check(policy, options)).problems.join("\n");

describe("a policy with all that is needed", () => {
  it.each(["beta", "public"])("lets a %s package be made", async (channel) => {
    const { problems, settings } = await check(APPROVED, { channel });

    expect(problems).toEqual([]);
    expect(settings).toMatchObject({
      channel,
      mode: "production",
      parts: { searchServices: [], gemini: false, inPage: false },
      privacyPolicyUrl: POLICY_ADDRESS,
    });
  });

  it("accepts a decision of today", async () => {
    const policy = policyOf(entry("R1", { date: TODAY }), entry("R6"));
    expect(await problemsOf(policy)).toBe("");
  });

  it("knows every provider of the code", () => {
    expect([...PROVIDERS_IN_EVERY_BUILD, "gemini"].sort()).toEqual([...PROVIDER_TYPES].sort());
  });
});

describe("AC-035a: no package", () => {
  it.each([
    ["is missing", null],
    ["is empty", ""],
    ["is not JSON", "{ entries: [] }"],
    ["is a list", "[]"],
    ["is null", "null"],
    ["has no entries", "{}"],
    ["has an empty list", '{ "entries": [] }'],
    ["has a field that nobody knows", '{ "entries": [], "force": true }'],
  ])("the file %s", async (_name, policy) => {
    const problems = await problemsOf(policy);

    expect(problems).toContain("R1");
    expect(problems).toContain("R6");
  });

  it("the file is a link to another file", async () => {
    const root = await projectWith(null);
    const elsewhere = join(root, "elsewhere.json");
    await writeFile(elsewhere, APPROVED);
    await symlink(elsewhere, join(root, POLICY_FILE));

    const { problems } = await checkRelease({
      root,
      args: ["--channel", "beta"],
      env: ENV,
      today: TODAY,
    });
    expect(problems.join("\n")).toContain("R1");
  });

  describe.each(["R1", "R6"])("%s", (id) => {
    const other = entry(id === "R1" ? "R6" : "R1");

    it("is not there", async () => {
      expect(await problemsOf(policyOf(other))).toContain(`${id}: `);
    });

    it.each([
      ["no name", "name", undefined],
      ["an empty name", "name", ""],
      ["a name of spaces", "name", "   "],
      ["a name without a letter", "name", "???"],
      ["a name that stands for one", "name", "TODO"],
      ["a name that is no text", "name", ["Made-up Person"]],
      ["no date", "date", undefined],
      ["an empty date", "date", ""],
      ["a date that does not exist", "date", "2030-02-30"],
      ["a date in words", "date", "1 June 2030"],
      ["a date with a time", "date", "2030-06-01T10:00:00Z"],
      ["a date to come", "date", "2030-06-16"],
      ["no decision", "decision", undefined],
      ["an empty decision", "decision", ""],
      ["a decision in other letters", "decision", "Approved"],
      ["a decision that is true", "decision", true],
      ["an open decision", "decision", "pending"],
      ["a rejection", "decision", "rejected"],
      ["no evidence", "evidence", undefined],
      ["empty evidence", "evidence", ""],
      ["evidence that stands for some", "evidence", "tbd"],
      ["no channels", "channels", undefined],
      ["an empty list of channels", "channels", []],
      ["an unknown channel", "channels", ["beta", "public", "all"]],
      ["one channel as a text", "channels", "public"],
      ["a channel twice", "channels", ["public", "public"]],
      ["an approval for beta only", "channels", ["beta"]],
      ["a field that nobody knows", "note", "made up"],
    ])("has %s", async (_name, field, value) => {
      const changed =
        value === undefined ? without(entry(id), field) : entry(id, { [field]: value });

      expect(await problemsOf(policyOf(other, changed))).toContain(`${id}: `);
    });

    it("an approval for the public channel does not count for beta", async () => {
      const policy = policyOf(other, entry(id, { channels: ["public"] }));
      expect(await problemsOf(policy, { channel: "beta" })).toContain(`${id}: `);
    });

    it("stands there twice", async () => {
      expect(await problemsOf(policyOf(other, entry(id), entry(id)))).toContain("twice");
      const rejectedToo = policyOf(other, entry(id, { decision: "rejected" }), entry(id));
      expect(await problemsOf(rejectedToo)).toContain("twice");
    });
  });

  it("a field written twice, of which JSON would keep the last", async () => {
    const twice = APPROVED.replace(
      '"decision": "approved"',
      '"decision": "rejected", "decision": "approved"',
    );
    expect(JSON.parse(twice)).toEqual(JSON.parse(APPROVED));
    expect(await problemsOf(twice)).toContain("twice");
  });

  it.each([
    ["an entry that nobody knows", entry("R7")],
    ["an entry in small letters", entry("r1")],
    ["an entry without an ID", without(entry("R1"), "id")],
    ["an entry that is no object", "R1" as unknown as Fields],
    ["services in an entry other than R6", entry("Q7", { services: ["gemini"] })],
    ["an unfinished entry for a part", entry("Q7", { name: "" })],
  ])("%s, although R1 and R6 are in order", async (_name, extra) => {
    expect(await problemsOf(policyOf(entry("R1"), entry("R6"), extra))).not.toBe("");
  });
});

describe("AC-035b: parts without an approval stay out", () => {
  it("lists what is left out and which entry is missing", async () => {
    const { problems, leftOut } = await check(APPROVED);

    expect(problems).toEqual([]);
    expect(leftOut).toHaveLength(3);
    expect(leftOut.join("\n")).toMatch(/Gemini.*Q7[^]*search service.*Q8[^]*in-page mode.*C1/i);
  });

  it("takes a rejected part as left out", async () => {
    const policy = policyOf(entry("R1"), entry("R6"), entry("Q7", { decision: "rejected" }));
    const { problems, leftOut } = await check(policy);

    expect(problems).toEqual([]);
    expect(leftOut.join("\n")).toContain("Q7");
  });

  it.each([
    ["no Q7 entry", []],
    ["a rejected Q7 entry", [entry("Q7", { decision: "rejected" })]],
    ["a Q7 entry for beta only", [entry("Q7", { channels: ["beta"] })]],
  ])("refuses when Gemini is asked for by name with %s", async (_name, extra) => {
    const policy = policyOf(entry("R1"), entry("R6"), ...extra);
    expect(await problemsOf(policy, { env: { ...ENV, LUDDY_GEMINI: "on" } })).toContain("Q7: ");
  });

  it("holds Gemini only if it is approved and asked for", async () => {
    const policy = policyOf(entry("R1"), entry("R6"), entry("Q7"));
    const asked = await check(policy, { env: { ...ENV, LUDDY_GEMINI: "on" } });
    const notAsked = await check(policy);

    expect(asked.problems).toEqual([]);
    expect(asked.settings?.parts.gemini).toBe(true);
    expect(asked.leftOut.join("\n")).not.toContain("Gemini");
    expect(notAsked.settings?.parts.gemini).toBe(false);
    expect(notAsked.leftOut.join("\n")).toContain("LUDDY_GEMINI=on");
  });

  it("no approval lets in-page mode in while H1 is open", async () => {
    const env = { ...ENV, LUDDY_IN_PAGE: "on" };

    const withoutEntry = await problemsOf(APPROVED, { env });
    expect(withoutEntry).toContain("C1: ");
    expect(withoutEntry).toContain("H1");
    const withEntry = policyOf(entry("R1"), entry("R6"), entry("C1"));
    expect(await problemsOf(withEntry, { env })).toContain("H1");
  });
});

describe("AC-035c: data terms for each service", () => {
  it.each(PROVIDERS_IN_EVERY_BUILD)("names %s if R6 does not list it", async (service) => {
    const services = PROVIDERS_IN_EVERY_BUILD.filter((one) => one !== service);
    const policy = policyOf(entry("R1"), entry("R6", { services }));

    expect(await problemsOf(policy)).toMatch(new RegExp(`R6: .*${service}`));
  });

  it("names Gemini only if the build holds it", async () => {
    const services = [...PROVIDERS_IN_EVERY_BUILD];
    const policy = policyOf(entry("R1"), entry("R6", { services }), entry("Q7"));

    expect(await problemsOf(policy)).toBe("");
    expect(await problemsOf(policy, { env: { ...ENV, LUDDY_GEMINI: "on" } })).toMatch(
      /R6: .*gemini/,
    );
  });

  it.each([
    ["no list", undefined],
    ["an unknown service", [...PROVIDERS_IN_EVERY_BUILD, "all"]],
    ["a star", ["*"]],
    ["a service twice", [...PROVIDERS_IN_EVERY_BUILD, "openai"]],
  ])("refuses %s", async (_name, services) => {
    const changed = services ? entry("R6", { services }) : without(entry("R6"), "services");
    expect(await problemsOf(policyOf(entry("R1"), changed))).toContain("R6: ");
  });

  it("a search service needs Q8 and a place in R6", async () => {
    const root = await projectWith(APPROVED);
    const { settings } = await check(APPROVED);
    if (!settings) throw new Error("no settings");
    const parts = { ...settings.parts, searchServices: ["tavily"] as const };

    const make = () => assertReleasable({ ...settings, parts }, { root, today: TODAY });
    await expect(make()).rejects.toThrow(/R6: .*tavily/);
    await expect(make()).rejects.toThrow("Q8: ");
  });

  it("the build settings refuse a search service whatever the policy says", async () => {
    const services = [...PROVIDERS_IN_EVERY_BUILD, "tavily"];
    const policy = policyOf(entry("R1"), entry("R6", { services }), entry("Q8"));
    const env = { ...ENV, LUDDY_SEARCH_SERVICES: "tavily" };
    expect(await problemsOf(policy, { env })).toContain("LUDDY_SEARCH_SERVICES");
  });
});

describe("AC-035e: the address of the privacy policy", () => {
  it.each<[string, Record<string, string>]>([
    ["none", {}],
    ["an empty one", { LUDDY_PRIVACY_POLICY_URL: "" }],
    ...[
      "/privacy",
      "privacy.html",
      "policy.luddy.madeup/privacy",
      "http://policy.luddy.madeup/privacy",
      "file:///privacy.html",
      "https://",
      "https://example.com/privacy",
      "https://www.example.org/privacy",
      "https://luddy.invalid/privacy",
      "https://localhost/privacy",
      "https://127.0.0.1/privacy",
      "https://[::1]/privacy",
      "https://intranet/privacy",
      ...[
        "internal",
        "local",
        "lan",
        "home",
        "home.arpa",
        "corp",
        "private",
        "intranet",
        "onion",
      ].map((end) => `https://luddy.${end}/privacy`),
      "https://luddy.internal./privacy",
      "https://LUDDY.LOCAL/privacy",
      "https://someone:word@policy.luddy.madeup/privacy",
    ].map((url): [string, Record<string, string>] => [url, { LUDDY_PRIVACY_POLICY_URL: url }]),
  ])("refuses %s", async (_name, env) => {
    expect(await problemsOf(APPROVED, { env })).toContain("LUDDY_PRIVACY_POLICY_URL");
  });

  it("says at the same time which approvals are missing", async () => {
    const problems = await problemsOf('{ "entries": [] }', { env: {} });
    for (const word of ["LUDDY_PRIVACY_POLICY_URL", "R1: ", "R6: "])
      expect(problems).toContain(word);
  });
});

describe("the command line and the shell", () => {
  it.each([
    ["no channel", []],
    ["an empty channel", ["--channel", ""]],
    ["an unknown channel", ["--channel", "production"]],
    ["two channels", ["--channel", "beta", "--channel", "public"]],
    ["a channel without its name", ["beta"]],
    ["an unknown switch", ["--channel", "beta", "--force"]],
    ["one word more", ["--channel", "beta", "yes"]],
  ])("refuses %s", async (_name, args) => {
    expect(await problemsOf(APPROVED, { args })).toContain("--channel beta");
  });

  it.each([
    ["another channel", { LUDDY_CHANNEL: "beta" }, "LUDDY_CHANNEL"],
    ["an unknown name", { LUDDY_POLICY: "elsewhere.json" }, "LUDDY_POLICY"],
    ["a switch for all", { LUDDY_APPROVED: "true" }, "LUDDY_APPROVED"],
  ])("refuses a variable with %s", async (_name, extra, expected) => {
    expect(await problemsOf(APPROVED, { env: { ...ENV, ...extra } })).toContain(expected);
  });

  it("no variable takes the place of an approval", async () => {
    const env = { ...ENV, CI: "true", FORCE: "1", R1: "approved", npm_config_force: "true" };
    const problems = await problemsOf('{ "entries": [] }', { env });
    expect(problems).toContain("R1: ");
    expect(problems).toContain("R6: ");
  });
});

describe("the project itself", () => {
  const root = new URL("..", import.meta.url).pathname;

  it("is committed with an empty list of entries (constitution §1.12)", async () => {
    expect(JSON.parse(await readFile(join(root, POLICY_FILE), "utf8"))).toEqual({ entries: [] });
  });

  it.each(["beta", "public"])("gives no %s package", async (channel) => {
    const { problems } = await checkRelease({ root, args: ["--channel", channel], env: ENV });
    expect(problems.join("\n")).toMatch(/R1: [^]*R6: /);
  });

  it("the pattern in release/README.md is refused as long as it is not filled in", async () => {
    const readme = await readFile(join(root, "release/README.md"), "utf8");
    const pattern = /```json\n([^]*?)```/.exec(readme)?.[1] ?? "";
    expect(pattern).toContain('"R1"');
    expect(await problemsOf(pattern)).toMatch(/R1: [^]*R6: /);
  });

  it("the command ends with an error and says why", async () => {
    const run = promisify(execFile)(process.execPath, ["scripts/check-release.mjs"], { cwd: root });
    await expect(run).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("--channel beta") as string,
    });
  });
});

describe("main", () => {
  const options = { args: ["--channel", "public"], env: ENV, today: TODAY };

  it("says what a package would leave out, and gives no code for an error", async () => {
    const log = vi.spyOn(console, "log").mockReturnValue();

    expect(await main({ ...options, root: await projectWith(APPROVED) })).toBe(0);
    const said = log.mock.calls.join("\n");
    expect(said).toContain("Left out");
    expect(said).toContain("Q7");
  });

  it("gives the code of an error", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue();

    expect(await main({ ...options, root: await projectWith(null) })).toBe(1);
    expect(error.mock.calls.join("\n")).toContain("R1: ");
  });
});

describe("the build itself", () => {
  it("a build for a channel is refused without the approvals", async () => {
    const { settings } = await check(APPROVED);
    if (!settings) throw new Error("no settings");

    const options = { today: TODAY };
    await expect(
      assertReleasable(settings, { ...options, root: await projectWith(APPROVED) }),
    ).resolves.toBeUndefined();
    await expect(
      assertReleasable(settings, { ...options, root: await projectWith(null) }),
    ).rejects.toThrow("R1: ");
    await expect(assertReleasable(settings)).rejects.toThrow("R1: ");
  });

  it("a build without a channel needs none", async () => {
    const { settings } = await check(APPROVED);
    if (!settings) throw new Error("no settings");
    await expect(assertReleasable({ ...settings, channel: null })).resolves.toBeUndefined();
  });

  it("only the release command may write an archive", () => {
    expect(() => assertReleaseFolder(join("/any", WORK_FOLDER))).not.toThrow();
    expect(() => assertReleaseFolder("/any/.output")).toThrow("pnpm release:package");
  });
});
