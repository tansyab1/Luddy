import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compile } from "tailwindcss";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { buildTokenCss, run } from "./build-tokens.mjs";

const SHADCN_NAMES = [
  ...["background", "foreground", "card", "card-foreground", "popover", "popover-foreground"],
  ...["primary", "primary-foreground", "secondary", "secondary-foreground", "muted"],
  ...["muted-foreground", "accent", "accent-foreground", "destructive", "border", "input", "ring"],
  ...["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "sidebar", "sidebar-foreground"],
  ...["sidebar-primary", "sidebar-primary-foreground", "sidebar-accent"],
  ...["sidebar-accent-foreground", "sidebar-border", "sidebar-ring"],
];
const FEEDBACK_NAMES = [
  ...["primary-hover", "destructive-foreground", "destructive-hover", "success", "success-subtle"],
  ...["warning", "warning-subtle", "danger", "danger-subtle", "info", "info-subtle"],
  ...["verdict-supported", "verdict-disputed", "verdict-mixed", "verdict-insufficient"],
  ...["verdict-unverified"],
];
const SEMANTIC_NAMES = [...SHADCN_NAMES, ...FEEDBACK_NAMES];

const tokensPath = new URL("../design/tokens.json", import.meta.url);
type TokenTree = Parameters<typeof buildTokenCss>[0];

function readTokens(): TokenTree {
  return JSON.parse(readFileSync(tokensPath, "utf8")) as TokenTree;
}

/** A copy of the real tokens with one leaf replaced. */
function withToken(path: string, token: unknown): TokenTree {
  const tokens = readTokens();
  const keys = path.split(".");
  const lastKey = keys.pop() ?? "";
  const parent = keys.reduce((node, key) => node[key] as TokenTree, tokens);
  parent[lastKey] = token;
  return tokens;
}

/** The declarations of the first rule with this selector. */
function declarations(css: string, selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `rule ${selector}`).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return new Map(
    [...body.matchAll(/(--?[\w-]+):\s*([^;]+);/g)].map(([, name = "", value = ""]) => [
      name,
      value,
    ]),
  );
}

const { extension, inPage } = await buildTokenCss(readTokens());

describe("semantic colours", () => {
  it("lists 47 names", () => {
    expect(new Set(SEMANTIC_NAMES).size).toBe(47);
  });

  it.each([
    ["extension light", extension, ":root"],
    ["extension dark", extension, ".dark"],
    ["extension dark by operating system", extension.slice(extension.indexOf("@media")), ":root"],
    ["in-page light", inPage, ":host"],
    ["in-page dark", inPage, ':host([data-theme="dark"])'],
  ])("defines every name in %s", (_name, css, selector) => {
    const rule = declarations(css, selector);

    expect(SEMANTIC_NAMES.filter((name) => !rule.get(`--${name}`)?.startsWith("oklch("))).toEqual(
      [],
    );
  });

  it("resolves aliases per theme and maps every name for Tailwind", () => {
    expect(declarations(extension, ":root").get("--primary")).toBe("oklch(0.41 0.125 340)");
    expect(declarations(extension, ".dark").get("--primary")).toBe("oklch(0.79 0.095 340)");
    expect(declarations(inPage, ":host").get("--primary")).toBe("oklch(0.41 0.125 340)");

    const theme = declarations(extension, "@theme inline");
    expect(SEMANTIC_NAMES.filter((n) => theme.get(`--color-${n}`) !== `var(--${n})`)).toEqual([]);
  });

  it("keeps the raw palette out of both files", () => {
    expect(extension + inPage).not.toMatch(/mulberry|neutral-\d/);
  });
});

describe("other tokens", () => {
  it("keeps rem on extension pages and uses px at 16 px in the page", () => {
    const root = declarations(extension, ":root");
    const host = declarations(inPage, ":host");

    expect(root.get("--radius")).toBe("0.375rem");
    expect(host.get("--radius")).toBe("6px");
    expect(root.get("--ds-density-control-md")).toBe("2.25rem");
    expect(host.get("--ds-density-control-md")).toBe("36px");
    expect(inPage).not.toMatch(/\drem\b/);
  });

  it("emits font, spacing, radius, shadow, motion, z and component tokens", () => {
    const root = declarations(extension, ":root");

    expect(root.get("--ds-font-family-sans")).toBe(
      '"Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif',
    );
    expect(root.get("--ds-font-size-display")).toBe("clamp(2rem, 1.659rem + 1.705vw, 2.75rem)");
    expect(root.get("--ds-font-line-height-body")).toBe("1.55");
    expect(root.get("--ds-font-letter-spacing-display")).toBe("-0.025em");
    expect(root.get("--ds-space-4")).toBe("1rem");
    expect(root.get("--ds-radius-md")).toBe("0.375rem");
    expect(root.get("--ds-border-width-focus")).toBe("2px");
    expect(root.get("--ds-shadow-card")).toBe(
      "0px 1px 2px 0px oklch(0.15 0.006 325 / 0.06), 0px 4px 12px 0px oklch(0.15 0.006 325 / 0.08)",
    );
    expect(root.get("--ds-motion-duration-pulse")).toBe("1800ms");
    expect(root.get("--ds-motion-easing-out-expo")).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
    expect(root.get("--ds-z-modal")).toBe("300");
    expect(root.get("--ds-component-margin-column-width")).toBe("2rem");
  });

  it("names no font in the page that the page could define itself (M1 of the review)", () => {
    const inside = declarations(inPage, ":host");
    expect(inside.get("--ds-font-family-sans")).toBe("system-ui, sans-serif");
    expect(inside.get("--ds-font-family-mono")).toBe("monospace");
  });

  it("gives Tailwind's --tw-* variables defaults in the page only", () => {
    const defaults = declarations(inPage, ":host, *, ::before, ::after");

    expect(defaults.get("--tw-shadow")).toBe("0 0 #0000");
    expect(defaults.get("--tw-ring-shadow")).toBe("0 0 #0000");
    expect(defaults.get("--tw-border-style")).toBe("solid");
    expect(defaults.get("--tw-leading")).toBe("initial");
    expect(extension).not.toContain("--tw-");
  });
});

describe("Tailwind with the token files", () => {
  const require = createRequire(import.meta.url);
  const CLASSES = [
    ...["bg-primary", "text-sm", "font-medium", "rounded-md", "shadow-card", "h-control-md", "p-4"],
    ...["min-h-draft-min-height", "duration-fast", "ease-out-expo", "z-modal", "outline-focus"],
    ...["max-w-reading", "@regular:p-6", "leading-body", "tracking-display"],
  ];

  async function compileWith(css: string, classes: string[]): Promise<string> {
    const compiler = await compile(`@import "tailwindcss";\n${css}`, {
      loadStylesheet: async (id, base) => {
        const path = require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
        return Promise.resolve({ path, base, content: readFileSync(path, "utf8") });
      },
    });
    return compiler.build(classes);
  }

  it.each([
    ["extension", extension],
    ["in-page", inPage],
  ])("turns token classes into rules with the %s file", async (_name, css) => {
    const compiled = await compileWith(css, CLASSES);

    expect(CLASSES.filter((name) => !compiled.includes(`.${CSS_ESCAPE(name)} {`))).toEqual([]);
    expect(compiled).toContain("background-color: var(--primary)");
    expect(compiled).toContain("height: var(--ds-density-control-md)");
  });

  it("does not offer colours or sizes that are not tokens", async () => {
    const compiled = await compileWith(extension, ["bg-red-500", "text-7xl", "shadow-2xl"]);

    expect(compiled).not.toMatch(/\.(bg-red-500|text-7xl|shadow-2xl)/);
  });

  it("orders the --tw-* defaults below the utilities", async () => {
    const compiled = await compileWith(inPage, ["shadow-card"]);

    expect(compiled.indexOf("@layer properties")).toBeGreaterThanOrEqual(0);
    expect(compiled.indexOf("@layer properties")).toBeLessThan(compiled.indexOf("@layer theme"));
  });
});

/** Enough of CSS.escape for the class names above. */
function CSS_ESCAPE(name: string): string {
  return name.replace(/[@:]/g, String.raw`\$&`);
}

describe("invalid token files", () => {
  it.each([
    [
      "an unknown alias",
      "shadcn.light.primary",
      { $value: "{primitive.plum.700}" },
      "primitive.plum.700",
    ],
    ["an alias to a group", "radius.md", { $value: "{space}" }, "space"],
    ["an alias to itself", "radius.md", { $value: "{radius.md}" }, "radius.md"],
    ["an unknown unit", "space.4", { $value: { value: 1, unit: "em" } }, "space.4"],
    ["an unknown type", "z.modal", { $type: "gradient", $value: 1 }, "z.modal"],
    [
      "a colour outside OKLCH",
      "shadcn.light.ring",
      { $value: { colorSpace: "srgb", components: [1, 1, 1], alpha: 1 } },
      "shadcn.light.ring",
    ],
  ])("fails on %s and names it", async (_name, path, token, expected) => {
    await expect(buildTokenCss(withToken(path, token))).rejects.toThrow(expected);
  });
});

/** Each `run` compiles every Tailwind class, which is slow under coverage on a busy machine. */
const TOKEN_BUILD_LIMIT_MS = 30_000;

describe("command", { timeout: TOKEN_BUILD_LIMIT_MS }, () => {
  let outDir: string;
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    outDir = mkdtempSync(join(tmpdir(), "luddy-tokens-"));
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => rmSync(outDir, { recursive: true }));

  it("writes both files, after which the check passes", async () => {
    expect(await run([], outDir)).toBe(0);
    expect(readFileSync(join(outDir, "tokens.extension.css"), "utf8")).toBe(extension);
    expect(readFileSync(join(outDir, "tokens.in-page.css"), "utf8")).toBe(inPage);
    expect(await run(["--check"], outDir)).toBe(0);
  });

  it("fails the check and names a file that is stale or missing", async () => {
    writeFileSync(join(outDir, "tokens.extension.css"), extension);
    writeFileSync(join(outDir, "tokens.in-page.css"), `${inPage}\n`);

    expect(await run(["--check"], outDir)).toBe(1);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining("tokens.in-page.css"));

    rmSync(join(outDir, "tokens.extension.css"));
    expect(await run(["--check"], outDir)).toBe(1);
    expect(errors).toHaveBeenLastCalledWith(expect.stringContaining("tokens.extension.css"));
  });

  it("finds the committed files up to date", async () => {
    expect(await run(["--check"])).toBe(0);
  });
});
