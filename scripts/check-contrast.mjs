/**
 * Recomputes every contrast ratio of design-system §2 from design/tokens.json and fails below
 * WCAG 2.2 AA. Method: OKLCH to linear sRGB, rounded to 8 bits, then the WCAG 2.x formula.
 *
 * @typedef {import("./token-tree.mjs").TokenTree} TokenTree
 * @typedef {[red: number, green: number, blue: number]} Rgb Channels from 0 to 255
 * @typedef {{ pair: string, theme: string, needs: number, ratio: number }} Measurement
 */

import { z } from "zod";
import { readTokenTree, resolveToken } from "./token-tree.mjs";

const TEXT = 4.5;
/** Controls, focus rings and icons. */
const GRAPHIC = 3;
/** Rounding noise that still counts as inside sRGB. */
const GAMUT_TOLERANCE = 0.0005;

/** @type {[foreground: string, against: string, needs: number][]} */
export const THEME_PAIRS = [
  ["foreground", "background", TEXT],
  ["foreground", "muted", TEXT],
  ["card-foreground", "card", TEXT],
  ["popover-foreground", "popover", TEXT],
  ["muted-foreground", "background", TEXT],
  ["muted-foreground", "card", TEXT],
  ["muted-foreground", "muted", TEXT],
  ["muted-foreground", "popover", TEXT],
  ["muted-foreground", "secondary", TEXT],
  ["primary-foreground", "primary", TEXT],
  ["primary-foreground", "primary-hover", TEXT],
  ["primary", "background", TEXT],
  ["primary", "card", TEXT],
  ["primary", "muted", TEXT],
  ["primary", "accent", TEXT],
  ["secondary-foreground", "secondary", TEXT],
  ["accent-foreground", "accent", TEXT],
  ["foreground", "accent", TEXT],
  ["muted-foreground", "accent", TEXT],
  ["destructive-foreground", "destructive", TEXT],
  ["destructive-foreground", "destructive-hover", TEXT],
  ["destructive", "background", TEXT],
  ["destructive", "card", TEXT],
  ["sidebar-foreground", "sidebar", TEXT],
  ["muted-foreground", "sidebar", TEXT],
  ["sidebar-primary", "sidebar", TEXT],
  ["sidebar-primary-foreground", "sidebar-primary", TEXT],
  ["sidebar-accent-foreground", "sidebar-accent", TEXT],
  ["success", "background", TEXT],
  ["success", "card", TEXT],
  ["success", "success-subtle", TEXT],
  ["foreground", "success-subtle", TEXT],
  ["warning", "background", TEXT],
  ["warning", "card", TEXT],
  ["warning", "warning-subtle", TEXT],
  ["foreground", "warning-subtle", TEXT],
  ["danger", "background", TEXT],
  ["danger", "card", TEXT],
  ["danger", "danger-subtle", TEXT],
  ["foreground", "danger-subtle", TEXT],
  ["info", "background", TEXT],
  ["info", "card", TEXT],
  ["info", "info-subtle", TEXT],
  ["foreground", "info-subtle", TEXT],
  ["muted-foreground", "success-subtle", TEXT],
  ["primary", "success-subtle", TEXT],
  ["muted-foreground", "warning-subtle", TEXT],
  ["primary", "warning-subtle", TEXT],
  ["muted-foreground", "danger-subtle", TEXT],
  ["primary", "danger-subtle", TEXT],
  ["muted-foreground", "info-subtle", TEXT],
  ["primary", "info-subtle", TEXT],
  ["verdict-supported", "background", TEXT],
  ["verdict-supported", "card", TEXT],
  ["verdict-disputed", "background", TEXT],
  ["verdict-disputed", "card", TEXT],
  ["verdict-mixed", "background", TEXT],
  ["verdict-mixed", "card", TEXT],
  ["verdict-insufficient", "background", TEXT],
  ["verdict-insufficient", "card", TEXT],
  ["verdict-unverified", "background", TEXT],
  ["verdict-unverified", "card", TEXT],
  ["input", "background", GRAPHIC],
  ["input", "card", GRAPHIC],
  ["input", "muted", GRAPHIC],
  ["input", "popover", GRAPHIC],
  ["ring", "background", GRAPHIC],
  ["ring", "card", GRAPHIC],
  ["ring", "muted", GRAPHIC],
  ["ring", "popover", GRAPHIC],
  ["ring", "accent", GRAPHIC],
  ["ring", "secondary", GRAPHIC],
  ["sidebar-ring", "sidebar", GRAPHIC],
  ["primary", "card", GRAPHIC],
  ["input", "accent", GRAPHIC],
  ["input", "success-subtle", GRAPHIC],
  ["ring", "success-subtle", GRAPHIC],
  ["input", "warning-subtle", GRAPHIC],
  ["ring", "warning-subtle", GRAPHIC],
  ["input", "danger-subtle", GRAPHIC],
  ["ring", "danger-subtle", GRAPHIC],
  ["input", "info-subtle", GRAPHIC],
  ["ring", "info-subtle", GRAPHIC],
  ["chart-1", "card", GRAPHIC],
  ["chart-1", "background", GRAPHIC],
  ["chart-2", "card", GRAPHIC],
  ["chart-2", "background", GRAPHIC],
  ["chart-3", "card", GRAPHIC],
  ["chart-3", "background", GRAPHIC],
  ["chart-4", "card", GRAPHIC],
  ["chart-4", "background", GRAPHIC],
  ["chart-5", "card", GRAPHIC],
  ["chart-5", "background", GRAPHIC],
];

/** LinkedIn's colours are assumed: its page was not opened (design-system §2). */
const HOST_COLORS = /** @type {const} */ ({
  light: ["#ffffff", "#f4f2ee"],
  dark: ["#1b1f23", "#000000"],
});
const THEMES = /** @type {const} */ (["light", "dark"]);

export const HOST_PAIRS = THEMES.flatMap((theme) =>
  HOST_COLORS[theme].flatMap((host) => ["input", "ring"].map((token) => ({ token, theme, host }))),
);

const oklchColor = z.object({
  colorSpace: z.literal("oklch"),
  components: z.tuple([z.number(), z.number(), z.number()]),
  alpha: z.literal(1, "must be opaque: a contrast ratio needs one colour").default(1),
});

/** The published OKLab matrices (Björn Ottosson). @param {[number, number, number]} oklch */
function toLinearSrgb([lightness, chroma, hue]) {
  const angle = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

/** @param {number} linear */
function toEightBits(linear) {
  const value = Math.min(1, Math.max(0, linear));
  const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
}

/** @param {TokenTree} tree @param {string} theme @param {string} name @returns {Rgb} */
function readColor(tree, theme, name) {
  const { shadcn } = z
    .object({ shadcn: z.record(z.string(), z.record(z.string(), z.unknown())) })
    .parse(tree);
  const group = shadcn[theme] && name in shadcn[theme] ? "shadcn" : "feedback";
  const { path, value } = resolveToken(tree, `${group}.${theme}.${name}`);
  const result = oklchColor.safeParse(value);
  if (!result.success) throw new Error(`${path}: ${z.prettifyError(result.error)}`);
  const linear = toLinearSrgb(result.data.components);
  if (linear.some((part) => part < -GAMUT_TOLERANCE || part > 1 + GAMUT_TOLERANCE)) {
    throw new Error(`${path} is outside sRGB, so screens would show another colour`);
  }
  const [red = 0, green = 0, blue = 0] = linear.map(toEightBits);
  return [red, green, blue];
}

/** @param {string} hex @returns {Rgb} */
const parseHex = (hex) => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

/** @param {Rgb} color */
function luminance(color) {
  const [red = 0, green = 0, blue = 0] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** @param {Rgb} first @param {Rgb} second */
function contrastRatio(first, second) {
  const [darker = 0, lighter = 0] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** @param {TokenTree} tree @returns {Measurement[]} */
export function measureContrast(tree) {
  const themePairs = THEMES.flatMap((theme) =>
    THEME_PAIRS.map(([foreground, against, needs]) => ({
      pair: `${foreground} on ${against}`,
      theme,
      needs,
      ratio: contrastRatio(readColor(tree, theme, foreground), readColor(tree, theme, against)),
    })),
  );
  const hostPairs = HOST_PAIRS.map(({ token, theme, host }) => ({
    pair: `${token} on ${host}`,
    theme: `${theme}, LinkedIn page`,
    needs: GRAPHIC,
    ratio: contrastRatio(readColor(tree, theme, token), parseHex(host)),
  }));
  return [...themePairs, ...hostPairs];
}

/** @param {TokenTree} tree @returns {number} the exit code */
export function run(tree) {
  const results = measureContrast(tree);
  const failures = results.filter(({ ratio, needs }) => ratio < needs);
  for (const { pair, theme, ratio, needs } of failures) {
    console.error(`${pair} (${theme}): ${ratio.toFixed(2)}:1, needs ${needs}:1`);
  }
  if (failures.length > 0) return 1;
  console.log(`Contrast: ${results.length} pairs pass WCAG 2.2 AA.`);
  return 0;
}

if (import.meta.main) process.exitCode = run(readTokenTree());
