/**
 * Checks token values against their DTCG type and writes them as CSS.
 *
 * @typedef {import("./token-tree.mjs").Token} Token
 * @typedef {{ unit: "rem" | "px", fonts: "all" | "generic" }} Target
 */

import { z } from "zod";

export const PX_PER_REM = 16;

const dimension = z.object({ value: z.number(), unit: z.enum(["rem", "px"]) });
const color = z.object({
  colorSpace: z.literal("oklch"),
  components: z.tuple([z.number(), z.number(), z.number()]),
  alpha: z.number().min(0).max(1).default(1),
});
const shadowLayer = z.object({
  offsetX: dimension,
  offsetY: dimension,
  blur: dimension,
  spread: dimension,
  color,
});

/** @type {(value: number, digits?: number) => string} */
export const formatNumber = (value, digits = 4) => String(Number(value.toFixed(digits)));

/** @param {z.infer<typeof dimension>} size @param {Target} target */
function formatDimension({ value, unit }, target) {
  if (unit === "rem" && target.unit === "px") return `${formatNumber(value * PX_PER_REM)}px`;
  return `${formatNumber(value)}${unit}`;
}

/** @param {z.infer<typeof color>} value */
function formatColor({ components, alpha }) {
  const channels = components.join(" ");
  return alpha === 1 ? `oklch(${channels})` : `oklch(${channels} / ${alpha})`;
}

/** @param {z.infer<typeof shadowLayer>} layer @param {Target} target */
function formatShadowLayer({ offsetX, offsetY, blur, spread, color: layerColor }, target) {
  const lengths = [offsetX, offsetY, blur, spread].map((part) => formatDimension(part, target));
  return `${lengths.join(" ")} ${formatColor(layerColor)}`;
}

/** No `@font-face` rule can take these over. `ui-sans-serif` and `ui-monospace` it can. */
const GENERIC = /^(system-ui|sans-serif|monospace)$/;

/** Generic families and `ui-*` keywords must stay unquoted. @param {string} family */
const formatFamily = (family) =>
  /^(ui-[a-z-]+|system-ui|sans-serif|monospace)$/.test(family) ? family : `"${family}"`;

/** One schema per token type, which ends in the CSS text. @param {Target} target @param {string} path */
const schemasFor = (target, path) => ({
  color: color.transform(formatColor),
  cubicBezier: z
    .array(z.number())
    .length(4)
    .transform((points) => `cubic-bezier(${points.join(", ")})`),
  dimension: dimension.transform((size) => formatDimension(size, target)),
  duration: z
    .object({ value: z.number(), unit: z.enum(["ms", "s"]) })
    .transform(({ value, unit }) => `${value}${unit}`),
  fontFamily: z.array(z.string()).transform((families) => {
    const kept = families.filter((name) => target.fonts === "all" || GENERIC.test(name));
    return kept.map(formatFamily).join(", ");
  }),
  fontWeight: z.number().transform(String),
  // Letter spacing is a share of the font size.
  number: z
    .number()
    .transform((value) => (path.includes("letter-spacing") ? `${value}em` : `${value}`)),
  shadow: z
    .array(shadowLayer)
    .transform((layers) => layers.map((layer) => formatShadowLayer(layer, target)).join(", ")),
});

/**
 * Writes one resolved token as CSS, or fails with the token's name.
 * @param {Token} token
 * @param {Target} target
 * @returns {string}
 */
export function formatToken({ path, type, value }, target) {
  /** @type {Record<string, z.ZodType<string>>} */
  const schemas = schemasFor(target, path);
  const schema = schemas[type];
  if (!schema) throw new Error(`Design token ${path} has an unsupported type "${type}"`);
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Design token ${path} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
