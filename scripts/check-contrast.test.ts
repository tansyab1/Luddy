import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { HOST_PAIRS, THEME_PAIRS, measureContrast, run } from "./check-contrast.mjs";
import { readTokenTree } from "./token-tree.mjs";

type TokenTree = ReturnType<typeof readTokenTree>;
type Measurement = ReturnType<typeof measureContrast>[number];

const designSystem = readFileSync(
  new URL("../docs/design/design-system.md", import.meta.url),
  "utf8",
);

/** The approved figures: "foreground | background | 4.5:1 | 18.05:1 | 17.13:1 | AA". */
const documentedPairs = [
  ...designSystem.matchAll(
    /^\| ([\w-]+) \| ([\w-]+) \| ([\d.]+):1 \| ([\d.]+):1 \| ([\d.]+):1 \| AA \|$/gm,
  ),
].map(([, foreground, against, needs, light, dark]) => ({
  pair: `${foreground} on ${against}`,
  needs: Number(needs),
  light: Number(light),
  dark: Number(dark),
}));

/** The approved figures: "input (light) | `#ffffff` | 3:1 | 3.98:1 | AA". */
const documentedHostPairs = [
  ...designSystem.matchAll(
    /^\| ([\w-]+) \((light|dark)\) \| `(#[\da-f]{6})` \| 3:1 \| ([\d.]+):1 \| AA \|$/gm,
  ),
].map(([, token, theme, host, ratio]) => ({
  pair: `${token} on ${host}`,
  theme,
  ratio: Number(ratio),
}));

function withColor(theme: "light" | "dark", name: string, components: number[]): TokenTree {
  const tree = structuredClone(readTokenTree()) as Record<string, Record<string, TokenTree>>;
  const colors = tree.shadcn?.[theme];
  if (!colors) throw new Error("tokens have no such theme");
  colors[name] = { $value: { colorSpace: "oklch", components, alpha: 1 } };
  return tree;
}

function find(results: Measurement[], pair: string, theme: string): Measurement | undefined {
  return results.find((result) => result.pair === pair && result.theme === theme);
}

describe("measured pairs", () => {
  const results = measureContrast(readTokenTree());

  it("covers 93 pairs per theme and 8 assumed host colours", () => {
    expect(THEME_PAIRS).toHaveLength(93);
    expect(HOST_PAIRS).toHaveLength(8);
    expect(results).toHaveLength(93 * 2 + 8);
  });

  it("gives 18.05:1 for foreground on background in light", () => {
    const ratio = find(results, "foreground on background", "light")?.ratio ?? 0;

    expect(Math.abs(ratio - 18.05)).toBeLessThanOrEqual(0.01);
  });

  it("agrees with every figure and target in the approved design system", () => {
    expect(documentedPairs).toHaveLength(93);

    const differences = documentedPairs.flatMap(({ pair, needs, light, dark }, index) =>
      (["light", "dark"] as const)
        .map((theme) => ({ theme, expected: theme === "light" ? light : dark }))
        .filter(({ theme, expected }) => {
          const result = results.filter((r) => r.theme === theme)[index];
          return (
            result?.pair !== pair ||
            result.needs !== needs ||
            Math.abs(result.ratio - expected) > 0.01
          );
        })
        .map(({ theme }) => `${pair} (${theme})`),
    );
    expect(differences).toEqual([]);
  });

  it("agrees with every assumed host-page figure", () => {
    expect(documentedHostPairs).toHaveLength(8);

    const differences = documentedHostPairs.filter(({ pair, theme, ratio }) => {
      const result = results.find((r) => r.pair === pair && r.theme === `${theme}, LinkedIn page`);
      return !result || result.needs !== 3 || Math.abs(result.ratio - ratio) > 0.01;
    });
    expect(differences).toEqual([]);
  });

  it("refuses a colour that sRGB cannot show", () => {
    const tree = withColor("dark", "ring", [0.7, 0.4, 340]);

    expect(() => measureContrast(tree)).toThrow(/shadcn\.dark\.ring.*sRGB/);
  });

  it("refuses a colour that is not opaque", () => {
    const tree = withColor("light", "ring", [0.58, 0.15, 340]);
    const colors = (tree as Record<string, Record<string, Record<string, unknown>>>).shadcn?.light;
    if (colors) {
      colors.ring = { $value: { colorSpace: "oklch", components: [0.58, 0.15, 340], alpha: 0.5 } };
    }

    expect(() => measureContrast(tree)).toThrow(/shadcn\.light\.ring.*opaque/);
  });
});

describe("command", () => {
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("passes with the approved tokens", () => {
    expect(run(readTokenTree())).toBe(0);
    expect(errors).not.toHaveBeenCalled();
  });

  it("fails on a lowered value and names the pair, theme and target", () => {
    const tree = withColor("dark", "muted-foreground", [0.5, 0.009, 325]);

    expect(run(tree)).toBe(1);

    const output = errors.mock.calls.flat().join("\n");
    expect(output).toMatch(/muted-foreground on background \(dark\): [\d.]+:1, needs 4\.5:1/);
    expect(output).not.toContain("(light)");
  });

  it("fails when an outline gets too weak against LinkedIn's page", () => {
    const tree = withColor("light", "input", [0.72, 0.009, 325]);

    expect(run(tree)).toBe(1);
    expect(errors.mock.calls.flat().join("\n")).toMatch(
      /input on #f4f2ee \(light, LinkedIn page\): [\d.]+:1, needs 3:1/,
    );
  });
});
