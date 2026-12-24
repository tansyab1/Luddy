/**
 * Decides whether a release package may be made (R-035, NR-124). It reads `release/policy.json`,
 * which only the project owner fills in, and any doubt means no. `release/README.md` explains the
 * entries. This stops a release by mistake, not a person who wants to get around it.
 */
import { lstat, readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { readBuildSettings } from "../src/shared/config/build-settings.ts";

export const POLICY_FILE = "release/policy.json";
/** `package-release.mjs` names the commit to the building step in it. */
export const COMMIT_VARIABLE = "PACKAGE_COMMIT";
export const RELEASE_FOLDER = ".output/release";
/** Only `pnpm release:package` builds here. */
export const WORK_FOLDER = `${RELEASE_FOLDER}/work`;
/** Gemini is a part of its own. A test compares both with the providers of the code. */
export const PROVIDERS_IN_EVERY_BUILD = ["openai", "anthropic", "compatible", "ollama"];

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHANNELS = ["beta", "public"];
const NEEDED_BY_ALL = ["R1", "R6"];
const USAGE = "Name one channel: --channel beta or --channel public";
const ADDRESS_NAME = "LUDDY_PRIVACY_POLICY_URL";

/**
 * @typedef {import("../src/shared/config/build-settings.ts").BuildSettings} BuildSettings
 * @typedef {{ id: string, decision: string, channels: string[], services?: string[] }} Entry
 * @typedef {Record<string, string | undefined>} Environment
 */

/**
 * The parts that a build can leave out. A part with a blocker cannot be released by an approval
 * alone: whoever solves the blocker removes it here.
 * @type {{ name: string, entry: string, variable: string, blocker?: string,
 *   isIn: (parts: BuildSettings["parts"]) => boolean }[]}
 */
const PARTS = [
  { name: "Gemini", entry: "Q7", variable: "LUDDY_GEMINI=on", isIn: ({ gemini }) => gemini },
  {
    name: "Search service",
    entry: "Q8",
    variable: "LUDDY_SEARCH_SERVICES=tavily",
    isIn: ({ searchServices }) => searchServices.length > 0,
  },
  {
    name: "In-page mode",
    entry: "C1",
    variable: "LUDDY_IN_PAGE=on",
    isIn: ({ inPage }) => inPage,
    blocker: "H1 is open: LinkedIn's page can find out and change what stands in Luddy's card",
  },
];

/** Words that people write where an answer is still missing, and anything without a letter. */
const NO_ANSWER = /^(?:\P{L}*|todo|tbd|n\/?a|none|unknown|pending|open|x+)$/iu;
/** @param {readonly unknown[]} list */
const holdsEachOnce = (list) => new Set(list).size === list.length;

/** @param {string} today */
function policySchema(today) {
  const answer = z.string().refine((text) => !NO_ANSWER.test(text.trim()), "is not filled in");
  const fields = {
    name: answer,
    date: z.iso.date().refine((date) => date <= today, "lies in the future"),
    decision: z.enum(["approved", "rejected"]),
    channels: z.array(z.enum(CHANNELS)).min(1).refine(holdsEachOnce, "names a channel twice"),
    evidence: answer,
  };
  const services = z
    .array(z.enum([...PROVIDERS_IN_EVERY_BUILD, "gemini", "tavily"]))
    .refine(holdsEachOnce, "names a service twice");
  const entry = z.discriminatedUnion("id", [
    z.strictObject({ id: z.enum(["R1", "Q7", "Q8", "C1"]), ...fields }),
    z.strictObject({ id: z.literal("R6"), ...fields, services }),
  ]);
  return z.strictObject({
    entries: z
      .array(entry)
      .refine(
        (entries) => holdsEachOnce(entries.map(({ id }) => id)),
        "an entry stands there twice",
      ),
  });
}

/**
 * JSON keeps the last of two fields with the same name without a word. Then the text and the value
 * differ, apart from the spaces between the words.
 * @param {string} text @param {unknown} value
 */
const isWrittenOnce = (text, value) =>
  text.replace(/("(?:\\.|[^"\\])*")|\s+/g, "$1") === JSON.stringify(value);

/** @param {string} text @param {string} today @returns {{ entries: Entry[], problems: string[] }} */
function parsePolicy(text, today) {
  /** @type {unknown} */
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { entries: [], problems: [`${POLICY_FILE} is not valid JSON`] };
  }
  if (!isWrittenOnce(text, value)) {
    return { entries: [], problems: [`${POLICY_FILE} holds a field twice, or escaped letters`] };
  }
  const result = policySchema(today).safeParse(value);
  if (result.success) return { entries: result.data.entries, problems: [] };
  const problems = result.error.issues.map(({ path, message }) => {
    const [, index, ...field] = path;
    const id = z
      .object({ entries: z.array(z.unknown()) })
      .transform(({ entries }) => z.object({ id: z.string() }).safeParse(entries[Number(index)]))
      .safeParse(value).data?.data?.id;
    return `${id ?? POLICY_FILE}: ${field.join(".") || "entry"}: ${message}`;
  });
  return { entries: [], problems };
}

/** A link could lead to a file that nobody has reviewed. @param {string} root */
async function readPolicy(root) {
  const path = join(root, POLICY_FILE);
  try {
    return (await lstat(path)).isFile() ? await readFile(path, "utf8") : null;
  } catch {
    return null; // Not there or not readable: the caller refuses.
  }
}

/** The day on this computer's calendar, as in the entries. */
const dayOfToday = () => new Date().toLocaleDateString("sv");

/** @typedef {{ approves: (id: string) => boolean, services: string[], problems: string[] }} Policy */

/** @param {string} root @param {string} channel @param {string} today @returns {Promise<Policy>} */
async function policyFor(root, channel, today) {
  const text = await readPolicy(root);
  const { entries, problems } =
    text === null
      ? { entries: [], problems: [`${POLICY_FILE} is missing or is not a file`] }
      : parsePolicy(text, today);
  const approved = entries.filter(
    ({ decision, channels }) => decision === "approved" && channels.includes(channel),
  );
  /** @param {string} id */
  const approves = (id) => approved.some((entry) => entry.id === id);
  const missing = NEEDED_BY_ALL.filter((id) => !approves(id));
  return {
    approves,
    services: approved.find(({ id }) => id === "R6")?.services ?? [],
    problems: [...problems, ...missing.map((id) => noApproval(id, channel))],
  };
}

/** @param {string} id @param {string} channel */
const noApproval = (id, channel) => `${id}: there is no valid approval for the ${channel} channel`;

/** @param {Policy} policy @param {BuildSettings} settings @returns {string[]} */
function partProblems(policy, { parts, channel }) {
  const held = PARTS.filter(({ isIn }) => isIn(parts));
  const inBuild = [
    ...PROVIDERS_IN_EVERY_BUILD,
    ...(parts.gemini ? ["gemini"] : []),
    ...parts.searchServices,
  ];
  const unlisted = policy.approves("R6")
    ? inBuild.filter((service) => !policy.services.includes(service))
    : [];
  return [
    ...held
      .filter(({ entry }) => !policy.approves(entry))
      .map(({ name, entry }) => `${noApproval(entry, String(channel))} (${name})`),
    ...held.flatMap(({ name, blocker }) => (blocker ? [`${name}: ${blocker}`] : [])),
    ...unlisted.map((service) => `R6: does not list ${service}, which the build holds`),
  ];
}

/** Endings for examples, for this computer and for private networks. */
const PRIVATE_ENDING = new RegExp(
  `(?:^|\\.)(?:${[
    ...["example", "invalid", "test", "example\\.(?:com|net|org)"],
    ...["localhost", "local", "lan", "internal", "home", "arpa", "corp", "private", "intranet"],
    "onion",
  ].join("|")})$`,
);

/** An address that only an example, this computer or a private network has.
 * @param {string} address */
function isNoPublicAddress(address) {
  const { hostname, username, password } = new URL(address);
  return (
    username + password !== "" ||
    !/\.[a-z][a-z0-9-]*$/.test(hostname) ||
    PRIVATE_ENDING.test(hostname)
  );
}

/** @param {Environment} env @param {string} channel
 * @returns {{ settings: BuildSettings | null, problems: string[] }} */
function settingsFor(env, channel) {
  if (env.LUDDY_CHANNEL && env.LUDDY_CHANNEL !== channel) {
    return { settings: null, problems: [`LUDDY_CHANNEL names another channel than ${channel}`] };
  }
  try {
    const settings = readBuildSettings({
      mode: "production",
      env: { ...env, LUDDY_CHANNEL: channel },
    });
    const problems = isNoPublicAddress(settings.privacyPolicyUrl)
      ? [`${ADDRESS_NAME}: is no public address`]
      : [];
    return { settings, problems };
  } catch (error) {
    return { settings: null, problems: [String(error)] };
  }
}

/** @param {string[]} args @returns {string | null} */
function channelIn(args) {
  try {
    const { values } = parseArgs({
      args,
      options: { channel: { type: "string", multiple: true } },
    });
    const [channel = "", ...others] = values.channel ?? [];
    return others.length === 0 && CHANNELS.includes(channel) ? channel : null;
  } catch {
    return null; // An unknown switch or one word more.
  }
}

/**
 * `settings` are those of the package. They count only if there are no problems.
 * @param {{ root?: string, args: string[], env: Environment, today?: string }} request
 * @returns {Promise<{ problems: string[], leftOut: string[], settings: BuildSettings | null }>}
 */
export async function checkRelease({ root = ROOT, args, env, today = dayOfToday() }) {
  const channel = channelIn(args);
  if (!channel) return { problems: [USAGE], leftOut: [], settings: null };
  const { settings, problems } = settingsFor(env, channel);
  const policy = await policyFor(root, channel, today);
  if (!settings) return { problems: [...problems, ...policy.problems], leftOut: [], settings };
  const leftOut = PARTS.filter(({ isIn }) => !isIn(settings.parts)).map(
    ({ name, entry, variable }) =>
      policy.approves(entry)
        ? `${name}: ${entry} is approved, but ${variable} is not set`
        : `${name}: ${entry} is not approved for ${channel}`,
  );
  return {
    problems: [...problems, ...policy.problems, ...partProblems(policy, settings)],
    leftOut,
    settings,
  };
}

/** @param {string[]} problems */
export const refusal = (problems) => `No release package:\n${problems.join("\n")}`;

/**
 * For `wxt.config.ts`: `LUDDY_CHANNEL=public pnpm build` would otherwise make a build that looks
 * like a release without any question.
 * @param {BuildSettings} settings @param {{ root?: string, today?: string }} [options]
 */
export async function assertReleasable(settings, { root = ROOT, today = dayOfToday() } = {}) {
  if (!settings.channel) return;
  const policy = await policyFor(root, settings.channel, today);
  const problems = [...policy.problems, ...partProblems(policy, settings)];
  if (problems.length > 0) throw new Error(refusal(problems));
}

/** For `wxt.config.ts`: `wxt zip` must not make an archive. @param {string} folder */
export function assertReleaseFolder(folder) {
  if (normalize(folder).endsWith(normalize(WORK_FOLDER))) return;
  throw new Error("Only pnpm release:package makes a package (R-035)");
}

/** @param {Parameters<typeof checkRelease>[0]} request @returns {Promise<number>} the exit code */
export async function main(request) {
  const { problems, leftOut } = await checkRelease(request);
  if (problems.length > 0) {
    console.error(refusal(problems));
    return 1;
  }
  console.log(["The policy allows this package.", "Left out:", ...leftOut].join("\n"));
  return 0;
}

/* v8 ignore next 2 -- runs in a process of its own; a test starts it */
if (import.meta.main)
  process.exitCode = await main({ args: process.argv.slice(2), env: process.env });
