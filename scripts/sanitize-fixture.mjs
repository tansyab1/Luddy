/**
 * Makes a page for `tests/fixtures/linkedin` from a page that somebody saved:
 *
 *   node scripts/sanitize-fixture.mjs <saved page> <name in the fixtures folder>.html
 *
 * It builds a new page from a short list of things that may stay, so what it does not know is gone.
 * What stays: elements, roles, states, the three `data-` names that Luddy reads, the kind of an
 * address, and the few words that the page adapter looks for in labels. Read the result before you
 * commit it: an unusual structure can still say something about its page.
 *
 * Saving a page of the real LinkedIn is the project owner's step, and only after the decision about
 * LinkedIn's terms (R1, C1). This script opens no address.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const FIXTURES = "tests/fixtures/linkedin";
const USAGE = `Usage: node scripts/sanitize-fixture.mjs <saved page> <name in ${FIXTURES}>.html`;

const words = (/** @type {string} */ list) => new Set(list.split(" "));
/** They have no end tag. */
const VOID = words("img input br hr");
/** They stay as places, without what is in them. */
const HOLLOW = words("svg video audio canvas textarea");
const ELEMENTS = words(
  "a article aside b blockquote button code dd details dialog div dl dt em fieldset figcaption " +
    "figure footer form h1 h2 h3 h4 h5 h6 header i label legend li main nav ol optgroup option p " +
    "pre s section select small span strong sub summary sup table tbody td tfoot th thead time tr u ul",
);
const GONE = words(
  "script style link meta base title head iframe frame object embed applet noscript template " +
    "source track param",
);

const ROLES = words(
  "alert alertdialog article banner button cell checkbox columnheader combobox complementary " +
    "contentinfo dialog document feed figure form grid gridcell group heading img link list listbox " +
    "listitem log main menu menubar menuitem navigation none note option presentation progressbar " +
    "radio radiogroup region row rowgroup search searchbox separator slider status switch tab table " +
    "tablist tabpanel textbox toolbar tooltip tree treeitem",
);
const YES_NO = words("true false");
/** Attributes whose values come from a fixed list. */
const FIXED = new Map([
  ["role", ROLES],
  ["dir", words("ltr rtl auto")],
  ["type", words("button submit reset text search email hidden checkbox radio file")],
  ["contenteditable", words("true false plaintext-only")],
  ...["expanded", "modal", "hidden", "disabled", "pressed", "multiline"].map(
    (state) => /** @type {const} */ ([`aria-${state}`, YES_NO]),
  ),
]);
const FLAGS = words("hidden disabled readonly");
/** What `signals.ts` looks for in labels, names and addresses. */
const SIGNALS = "comment messag conversation advertisement promoted sponsored".split(" ");
const signalsIn = (/** @type {string} */ value) =>
  SIGNALS.filter((word) => value.toLowerCase().includes(word)).join(" ");
const ADDRESS_KIND = /^urn:li:(activity|share|ugcPost|comment|sponsored)/;
/** A page can write anything into the name of such an attribute, so only names that Luddy reads stay. */
const DATA_NAMES = words("data-urn data-id data-ad-id");

/** The same address gets the same number, so a test can still see that two things are one. */
function createNumbers() {
  /** @type {Map<string, number>} */
  const numbers = new Map();
  return (/** @type {string} */ value) => {
    const number = numbers.get(value) ?? numbers.size + 1;
    numbers.set(value, number);
    return number;
  };
}
/** @typedef {ReturnType<typeof createNumbers>} Numbers */

/** @param {string} value @param {Numbers} numberOf */
function cleanAddress(value, numberOf) {
  const kind = ADDRESS_KIND.exec(value)?.[1] ?? signalsIn(value).split(" ")[0];
  return kind ? `urn:li:${kind}:${numberOf(value)}` : "";
}

const personKind = (/** @type {string} */ href) =>
  /^(?:https:\/\/www\.linkedin\.com)?\/(in|company)\//.exec(href)?.[1];
function cleanLink(/** @type {string} */ href) {
  const kind = personKind(href);
  if (!kind) return "#";
  return kind === "in" ? "/in/person/" : "/company/company/";
}

/**
 * The value that may stay, or null.
 * @param {Element} element @param {string} name @param {string} value @param {Numbers} numberOf
 */
function cleanValue(element, name, value, numberOf) {
  const fixed = FIXED.get(name);
  if (fixed) return fixed.has(value.toLowerCase()) ? value.toLowerCase() : null;
  if (FLAGS.has(name)) return "";
  if (name === "href") return element.localName === "a" ? cleanLink(value) : null;
  if (name === "aria-label") return value && (signalsIn(value) || "label");
  if (name === "name") return signalsIn(value) || null;
  if (name === "data-urn" || name === "data-id") return cleanAddress(value, numberOf);
  return DATA_NAMES.has(name) ? "" : null;
}

/** @param {Element} element @param {Numbers} numberOf */
function attributesOf(element, numberOf) {
  const kept = new Map();
  for (const { name, value } of element.attributes) {
    const clean = cleanValue(element, name, value, numberOf);
    if (clean !== null) kept.set(name, clean);
  }
  return [...kept].map(([name, value]) => ` ${name}="${value}"`).join("");
}

/** @param {Element} element @param {Numbers} numberOf @returns {string} */
function inside(element, numberOf) {
  const isPerson = element.closest("a[href]") !== null;
  return [...element.childNodes]
    .map((node) => {
      if (node.nodeType === node.ELEMENT_NODE) {
        return cleanElement(/** @type {Element} */ (node), numberOf);
      }
      const isText = node.nodeType === node.TEXT_NODE && node.textContent?.trim();
      return isText && !isPerson ? "Text" : "";
    })
    .join("");
}

/** @param {Element} element @param {Numbers} numberOf @returns {string} */
function cleanElement(element, numberOf) {
  const { localName } = element;
  if (GONE.has(localName)) return "";
  const isKnown = [ELEMENTS, VOID, HOLLOW].some((names) => names.has(localName));
  const name = isKnown ? localName : "div";
  const start = `\n<${name}${attributesOf(element, numberOf)}>`;
  if (VOID.has(name)) return start;
  return `${start}${HOLLOW.has(name) ? "" : inside(element, numberOf)}</${name}>`;
}

/** @param {string} html A saved page. Nothing in it runs and nothing is loaded. */
export function sanitize(html) {
  const { document } = new JSDOM(html).window;
  const numberOf = createNumbers();
  const { documentElement: root, body } = document;
  return `<!doctype html>
<!-- Cleaned by scripts/sanitize-fixture.mjs. What its structure means is an assumption (C1). -->
<html lang="en"${attributesOf(root, numberOf)}>
<head><meta charset="utf-8"></head>
<body${attributesOf(body, numberOf)}>${inside(body, numberOf)}
</body>
</html>
`;
}

/** @param {string} folder @param {string} path */
function isInside(folder, path) {
  const way = relative(folder, path);
  return way !== "" && way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Where the path really is, also if its last folders do not exist yet. @param {string} path */
const realFolder = (path) => {
  let folder = path;
  while (!existsSync(folder)) folder = dirname(folder);
  return realpathSync(folder);
};

/** @param {{ root: string, args: readonly string[] }} options @returns {string} The new file. */
export function saveFixture({ root, args }) {
  const [saved, name] = args;
  if (args.length !== 2 || saved === undefined || name === undefined) throw new Error(USAGE);
  const fixtures = join(root, FIXTURES);
  const target = resolve(fixtures, name);
  const parent = dirname(target);
  const real = realpathSync(fixtures);
  const realParent = realFolder(parent);
  if (!isInside(fixtures, target) || !(realParent === real || isInside(real, realParent))) {
    throw new Error(`Only the fixtures folder ${FIXTURES} may be written to, not ${target}`);
  }
  if (!name.endsWith(".html")) throw new Error("The name must end in .html");
  if (isInside(realpathSync(root), realpathSync(saved))) {
    throw new Error("Keep the saved page outside the project, so that nobody commits it");
  }
  const clean = sanitize(readFileSync(saved, "utf8"));
  mkdirSync(parent, { recursive: true });
  // "wx" refuses a file that is there, and does not follow a link in its place.
  writeFileSync(target, clean, { flag: "wx" });
  return target;
}

/* v8 ignore start -- A test runs this part as a command, where the coverage is not measured. */
if (import.meta.main) {
  try {
    const root = fileURLToPath(new URL("..", import.meta.url));
    const target = saveFixture({ root, args: process.argv.slice(2) });
    console.log(`Written: ${target}\nRead it before you commit it.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
/* v8 ignore stop */
