/**
 * Turns design/tokens.json into the two CSS files that Luddy's code uses.
 *
 *   node scripts/build-tokens.mjs           writes the files
 *   node scripts/build-tokens.mjs --check   fails if a committed file is stale
 *
 * @typedef {import("./token-tree.mjs").TokenTree} TokenTree
 * @typedef {import("./token-tree.mjs").Token} Token
 * @typedef {[name: string, value: string]} Declaration
 * @typedef {import("./token-format.mjs").Target} Target
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { __unstable__loadDesignSystem as loadDesignSystem, compile } from "tailwindcss";
import { PX_PER_REM, formatNumber, formatToken } from "./token-format.mjs";
import { listTokens, readTokenTree, resolveToken } from "./token-tree.mjs";

const STYLES_DIR = fileURLToPath(new URL("../src/shared/styles", import.meta.url));
const HEADER =
  "/* Generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit: run `pnpm tokens:build`. */\n";

/** @type {Target} */
const EXTENSION = { unit: "rem", fonts: "all" };
// rem would follow LinkedIn's root font size. The page can define a font under any name, Luddy's too,
// and a font of its own could show other words than those that are there. Only the generic families
// belong to the browser.
/** @type {Target} */
const IN_PAGE = { unit: "px", fonts: "generic" };

const TOKEN_GROUPS = [
  ...["font.family", "font.weight", "font.size", "font.line-height", "font.letter-spacing"],
  ...["space", "radius", "border-width", "shadow", "density", "motion", "breakpoint", "container"],
  ...["z", "component"],
];

/** Text sizes with their line height and tracking (design system §3). */
const TEXT_STYLES = [
  { size: "xs", lineHeight: "ui" },
  { size: "sm", lineHeight: "ui" },
  { size: "base", lineHeight: "body" },
  { size: "lg", lineHeight: "heading", letterSpacing: "heading" },
  { size: "xl", lineHeight: "heading", letterSpacing: "heading" },
  { size: "2xl", lineHeight: "heading", letterSpacing: "heading" },
  { size: "display", lineHeight: "tight", letterSpacing: "display" },
];
/** The display size grows between these window widths (design system §3). */
const DISPLAY_RANGE_PX = { from: 320, to: 1024 };

/** Tailwind's own values are removed, so that a class outside the design system has no effect. */
const TAILWIND_RESETS = [
  ...["color", "font", "text", "font-weight", "leading", "tracking", "radius", "shadow"],
  ...["inset-shadow", "drop-shadow", "text-shadow", "ease", "breakpoint", "container"],
];

/** Token groups that become a Tailwind namespace, one to one. */
const THEME_NAMESPACES = [
  ["font.family", "font"],
  ["font.weight", "font-weight"],
  ["font.line-height", "leading"],
  ["font.letter-spacing", "tracking"],
  ["radius", "radius"],
  ["border-width", "border-width"],
  ["border-width", "outline-width"],
  ["shadow", "shadow"],
  ["density", "spacing"],
  ["component", "spacing"],
  ["motion.duration", "transition-duration"],
  ["motion.easing", "ease"],
  ["z", "z-index"],
];

/** @type {(path: string) => string} */
const variableName = (path) => `--ds-${path.replaceAll(".", "-")}`;

/** Size in rem at the smallest width, plus a share of the window width. @param {TokenTree} tree @param {Target} target */
function displaySize(tree, target) {
  const min = resolveToken(tree, "font.size.display-min");
  const max = resolveToken(tree, "font.size.display-max");
  /** @type {(token: Token) => number} */
  const pixels = (token) => Number.parseFloat(formatToken(token, IN_PAGE));
  const growth = (pixels(max) - pixels(min)) / (DISPLAY_RANGE_PX.to - DISPLAY_RANGE_PX.from);
  const startPx = pixels(min) - growth * DISPLAY_RANGE_PX.from;
  const start =
    target.unit === "px"
      ? `${formatNumber(startPx, 3)}px`
      : `${formatNumber(startPx / PX_PER_REM, 3)}rem`;
  const middle = `${start} + ${formatNumber(growth * 100, 3)}vw`;
  return `clamp(${formatToken(min, target)}, ${middle}, ${formatToken(max, target)})`;
}

/** @param {TokenTree} tree @param {"light" | "dark"} theme @returns {Declaration[]} */
function colorDeclarations(tree, theme) {
  const tokens = [...listTokens(tree, `shadcn.${theme}`), ...listTokens(tree, `feedback.${theme}`)];
  return tokens.map((token) => [
    `--${token.path.split(".").at(-1)}`,
    formatToken(token, EXTENSION),
  ]);
}

/** @param {TokenTree} tree @param {Target} target @returns {Declaration[]} */
function sharedDeclarations(tree, target) {
  const tokens = TOKEN_GROUPS.flatMap((group) => listTokens(tree, group)).filter(
    ({ path }) => !path.startsWith("font.size.display-"),
  );
  return [
    ["--radius", formatToken(resolveToken(tree, "shadcn.radius"), target)],
    ...tokens.map(
      (token) =>
        /** @type {Declaration} */ ([variableName(token.path), formatToken(token, target)]),
    ),
    [variableName("font.size.display"), displaySize(tree, target)],
  ];
}

/** @returns {Declaration[]} */
function textThemeDeclarations() {
  return TEXT_STYLES.flatMap(({ size, lineHeight, letterSpacing }) => {
    /** @type {Declaration[]} */
    const style = [
      [`--text-${size}`, `var(${variableName(`font.size.${size}`)})`],
      [`--text-${size}--line-height`, `var(${variableName(`font.line-height.${lineHeight}`)})`],
    ];
    const tracking = `var(${variableName(`font.letter-spacing.${letterSpacing}`)})`;
    return letterSpacing ? [...style, [`--text-${size}--letter-spacing`, tracking]] : style;
  });
}

/** The names under which Tailwind classes find the tokens. @param {TokenTree} tree @param {Target} target @returns {Declaration[]} */
function themeDeclarations(tree, target) {
  /** @type {Declaration[]} */
  const namespaces = THEME_NAMESPACES.flatMap(([group = "", namespace]) =>
    listTokens(tree, group).map(({ path }) => {
      const name = path.slice(group.length + 1).replaceAll(".", "-");
      return /** @type {Declaration} */ ([`--${namespace}-${name}`, `var(${variableName(path)})`]);
    }),
  );
  // Media and container queries cannot read variables, so these are plain values.
  /** @type {Declaration[]} */
  const queries = ["breakpoint", "container"].flatMap((group) =>
    listTokens(tree, group).map(
      (token) =>
        /** @type {Declaration} */ ([
          `--${token.path.replaceAll(".", "-")}`,
          formatToken(token, target),
        ]),
    ),
  );
  return [
    ...TAILWIND_RESETS.map((name) => /** @type {Declaration} */ ([`--${name}-*`, "initial"])),
    ...colorDeclarations(tree, "light").map(
      ([name]) => /** @type {Declaration} */ ([`--color-${name.slice(2)}`, `var(${name})`]),
    ),
    ["--spacing", `var(${variableName("space.1")})`],
    ["--spacing-section", `var(${variableName("space.section")})`],
    ...textThemeDeclarations(),
    ...namespaces,
    ...queries,
  ];
}

/**
 * Tailwind registers its `--tw-*` variables with `@property`, which has no effect inside a shadow
 * root (architecture §11). This asks the installed Tailwind for all of them and their start values.
 * @returns {Promise<Declaration[]>}
 */
async function tailwindDefaults() {
  const path = createRequire(import.meta.url).resolve("tailwindcss/index.css");
  const source = readFileSync(path, "utf8");
  const options = { loadStylesheet: () => Promise.resolve({ path, base: "", content: source }) };
  const input = '@import "tailwindcss";';
  const classes = (await loadDesignSystem(input, options)).getClassList().map(([name]) => name);
  const css = (await compile(input, options)).build(classes);
  return [...css.matchAll(/@property (--tw-[\w-]+) \{([^}]*)\}/g)].map(
    ([, name = "", body = ""]) => [name, /initial-value: ([^;]+);/.exec(body)?.[1] ?? "initial"],
  );
}

/** @type {(selector: string, declarations: Declaration[]) => string} */
const rule = (selector, declarations) =>
  `${selector} {\n${declarations.map(([name, value]) => `  ${name}: ${value};\n`).join("")}}\n`;

/** @type {(text: string) => string} */
const indent = (text) => text.replace(/^(?=.)/gm, "  ");

/** @type {(scheme: "light" | "dark") => Declaration} */
const colorScheme = (scheme) => ["color-scheme", scheme];

/** @param {TokenTree} tree @returns {Promise<{ extension: string, inPage: string }>} */
export async function buildTokenCss(tree) {
  const light = [colorScheme("light"), ...colorDeclarations(tree, "light")];
  const dark = [colorScheme("dark"), ...colorDeclarations(tree, "dark")];
  const extension = [
    rule(":root", [...light, ...sharedDeclarations(tree, EXTENSION)]),
    `@media (prefers-color-scheme: dark) {\n${indent(rule(":root", dark))}}\n`,
    rule(".dark", dark),
    rule("@theme inline", themeDeclarations(tree, EXTENSION)),
  ];
  const defaults = rule(":host, *, ::before, ::after", await tailwindDefaults());
  const inPage = [
    `@layer properties {\n${indent(defaults)}}\n`,
    rule(":host", [...light, ...sharedDeclarations(tree, IN_PAGE)]),
    rule(':host([data-theme="dark"])', dark),
    rule("@theme inline", themeDeclarations(tree, IN_PAGE)),
  ];
  return {
    extension: [HEADER, ...extension].join("\n"),
    inPage: [HEADER, ...inPage].join("\n"),
  };
}

/** @param {string} path */
function readIfPresent(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return undefined;
    throw error;
  }
}

/** @param {string[]} args @param {string} [outDir] @returns {Promise<number>} the exit code */
export async function run(args, outDir = STYLES_DIR) {
  const { extension, inPage } = await buildTokenCss(readTokenTree());
  const outputs = { "tokens.extension.css": extension, "tokens.in-page.css": inPage };
  if (args.includes("--check")) {
    const stale = Object.entries(outputs)
      .filter(([name, css]) => readIfPresent(join(outDir, name)) !== css)
      .map(([name]) => name);
    if (stale.length === 0) return 0;
    console.error(`Stale token output: ${stale.join(", ")}. Run "pnpm tokens:build".`);
    return 1;
  }
  mkdirSync(outDir, { recursive: true });
  for (const [name, css] of Object.entries(outputs)) writeFileSync(join(outDir, name), css);
  console.log(`Wrote ${Object.keys(outputs).join(" and ")}.`);
  return 0;
}

if (import.meta.main) process.exitCode = await run(process.argv.slice(2));
