/** README, change log and the drafts for a release: what they name exists, and they claim nothing. */
import { existsSync, globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import { manifest } from "../../scripts/manifest.snapshot.json";
import { DIAGNOSTICS_MAX_COUNT, USAGE_RETENTION_DAYS } from "../../src/shared/config/limits";
import { PROVIDER_ORIGINS } from "../e2e/support/hosts";

const DRAFTS = ["privacy-policy", "store-listing", "checklist", "runbook"].map(
  (name) => `docs/release/${name}.md`,
);
const TEXTS = ["README.md", "CHANGELOG.md", "release/README.md", ...DRAFTS];
const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
const oneLine = (text: string) => text.replaceAll(/\s+/g, " ");

/** Commands of pnpm itself. */
const OF_PNPM = ["install", "exec"];
const commandsIn = (text: string) =>
  [...text.matchAll(/\bpnpm ([a-z][a-z0-9:-]*)/g)]
    .map(([, name = ""]) => name)
    .filter((name) => !OF_PNPM.includes(name));
const missingIn = (text: string) =>
  commandsIn(text).filter((name) => !Object.hasOwn(packageJson.scripts, name));

const APPROVAL =
  /approv|endors|certif|permit|allow|compl(?:y|ies|iant|iance)|partner|authori[sz]|official|conform|affiliat|connected to/i;
const DENIAL = /\b(?:not|no|nobody|never|without|neither|nor|open|whether|risk)\b/i;
/** Sentences that say something good about LinkedIn's view of Luddy, and do not deny it. */
const claimsIn = (text: string) =>
  oneLine(text)
    .split(/(?<=[.!?:|])\s/)
    .filter((one) => /linkedin/i.test(one) && APPROVAL.test(one) && !DENIAL.test(one));

describe("README", () => {
  it("names the commands that a new developer needs, and each exists", () => {
    const text = read("README.md");
    expect(commandsIn(text)).toEqual(
      expect.arrayContaining(["dev", "build", "test", "verify", "check:release"]),
    );
    expect(missingIn(text)).toEqual([]);
  });

  it.each(["What Luddy is", "Setup", "Commands", "Limits", "LinkedIn risk"])(
    "has the part %s",
    (heading) => {
      expect(read("README.md")).toContain(`\n## ${heading}\n`);
    },
  );
});

describe("every text", () => {
  it.each(TEXTS)("%s exists and names only commands that exist", (path) => {
    expect(read(path).length).toBeGreaterThan(200);
    expect(missingIn(read(path))).toEqual([]);
  });

  it("the search for commands finds one that does not exist", () => {
    expect(missingIn("Run `pnpm publish-it --now`, then `pnpm install`.")).toEqual(["publish-it"]);
  });

  it.each([...TEXTS, "public/_locales/en/messages.json"])(
    "%s claims no approval by or compliance with LinkedIn",
    (path) => {
      expect(claimsIn(read(path))).toEqual([]);
    },
  );

  it.each([
    "Luddy is approved by LinkedIn.",
    "It complies with LinkedIn's terms.",
    "An official LinkedIn partner.",
  ])("the search for claims finds: %s", (claim) => {
    expect(claimsIn(`A sentence before. ${claim}`)).toEqual([claim]);
  });

  it.each(TEXTS)("%s invents no contact: no mail address and no address of its own", (path) => {
    const text = read(path);
    expect(text).not.toMatch(/[\w.]+@[\w-]+\.\w+/);
    const known = [
      "developer.chrome.com",
      "localhost",
      "127.0.0.1",
      "semver.org",
      "keepachangelog",
    ];
    const places = [...text.matchAll(/https?:\/\/([\w.-]+)/g)].map(([, host = ""]) => host);
    expect(places.filter((host) => !known.some((one) => host.includes(one)))).toEqual([]);
  });
});

describe("the drafts", () => {
  it.each(DRAFTS)("%s says at its top that it needs a review", (path) => {
    expect(read(path).split("\n").slice(0, 6).join("\n")).toContain(
      "needs the project owner's and legal review",
    );
  });

  it("no other document is in the folder without this mark", () => {
    expect(globSync("docs/release/*").sort()).toEqual([...DRAFTS].sort());
  });

  it("the policy and the listing mark what is not known", () => {
    for (const path of DRAFTS.slice(0, 2)) expect(read(path)).toMatch(/\[OWNER: [^\]]+\]/);
  });

  it.each(["R1", "R6", "Q7", "Q8", "C1", "S1"])("the checklist shows %s as open", (decision) => {
    expect(read("docs/release/checklist.md")).toMatch(
      new RegExp(`\\| ${decision} \\|.*\\| Open \\|`),
    );
  });
});

describe("what the drafts say about the code", () => {
  const listing = read("docs/release/store-listing.md");
  const policy = oneLine(read("docs/release/privacy-policy.md"));

  it("the voice profile goes with drafts, and never with research", () => {
    expect(policy).toMatch(/\*\*Drafts:\*\*[^*]*voice profile[^*]*writing samples/);
    expect(policy).toMatch(/\*\*Research:\*\*[^*]*never carries your voice profile/);
    expect(policy).not.toMatch(/Requests carry/);
  });

  it("the listing gives a reason for each permission in the manifest, and for no other", () => {
    const { permissions, optional_host_permissions: hosts } = manifest;
    const [, table = ""] = listing.split("\n## Permissions\n");
    const named = [...(table.split("\n## ")[0] ?? "").matchAll(/^\| `([^`]+)` \|/gm)];
    expect(named.map(([, name]) => name).sort()).toEqual([...permissions, ...hosts].sort());
  });

  it("the policy names each place that Luddy knows, the times and the Limited Use rules", () => {
    for (const origin of PROVIDER_ORIGINS) expect(policy).toContain(new URL(origin).host);
    expect(policy).toContain(`${USAGE_RETENTION_DAYS} days`);
    expect(policy).toContain(`last ${DIAGNOSTICS_MAX_COUNT}`);
    expect(policy).toContain("Limited Use");
  });

  it("the policy says what older test builds may have left in a Chrome profile", () => {
    expect(policy).toMatch(/older test build[^.]*typed/i);
  });

  it("the runbook has the alert rule of the architecture", () => {
    const rule = oneLine(read("docs/release/runbook.md"));
    expect(rule).toMatch(/any reported account restriction, or a failure rate of 5% or more/i);
    expect(rule).toMatch(/pause/i);
  });
});
