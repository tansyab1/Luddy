import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { __unstable__loadDesignSystem as loadDesignSystem } from "tailwindcss";
import ts from "typescript";
import { beforeAll, describe, expect, it } from "vitest";

const ENTRY = "src/shared/styles/extension.css";
const CLASS_FUNCTIONS = new Set(["cn", "cva"]);
/** Names for other classes to refer to. They have no CSS of their own. */
const MARKER = /^(?:group|peer)(?:\/[\w-]+)?$/;

type DesignSystem = Awaited<ReturnType<typeof loadDesignSystem>>;

function loadStylesheet(id: string, base: string) {
  const path = id.startsWith(".")
    ? resolve(base, id)
    : createRequire(import.meta.url).resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
  return Promise.resolve({ path, base: dirname(path), content: readFileSync(path, "utf8") });
}

const isClassPlace = (node: ts.Node) =>
  (ts.isJsxAttribute(node) && node.name.getText() === "className") ||
  (ts.isCallExpression(node) && CLASS_FUNCTIONS.has(node.expression.getText()));

/** Names of variants, such as "outline" in `defaultVariants`, are not classes. */
const isVariantName = (node: ts.Node) =>
  ts.isPropertyAssignment(node) && node.name.getText() === "defaultVariants";

/** Every class name written in a `className`, or in a call of `cn` or `cva`. */
function classNamesIn(fileName: string, code: string): string[] {
  const names: string[] = [];
  const visit = (node: ts.Node, isInside: boolean) => {
    if (isVariantName(node)) return;
    const isHere = isInside || isClassPlace(node);
    if (isHere && (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))) {
      names.push(...node.text.split(/\s+/).filter(Boolean));
    }
    ts.forEachChild(node, (child) => visit(child, isHere));
  };
  visit(
    ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
    false,
  );
  return names;
}

const withoutCss = (system: DesignSystem, names: string[]) => {
  const candidates = [...new Set(names)].filter((name) => !MARKER.test(name));
  const css = system.candidatesToCss(candidates);
  return candidates.filter((_, index) => css[index] === null);
};

const files = globSync([
  "src/shared/ui/**/*.tsx",
  "src/features/*/ui/**/*.tsx",
  "src/entrypoints/{app,sidepanel}/**/*.tsx",
]).filter((path) => !path.includes(".test."));

describe("classes of the components", () => {
  let system: DesignSystem;
  beforeAll(async () => {
    const base = resolve(dirname(ENTRY));
    system = await loadDesignSystem(readFileSync(ENTRY, "utf8"), { base, loadStylesheet });
  });

  it("finds the classes and the ones without CSS", () => {
    const code = `
      const look = cva("flex font-normal", { variants: { size: { sm: "rounded-xs" } }, defaultVariants: { size: "sm" } });
      const View = () => <p className={cn("bg-red-500", on && "group/a")} title="not-a-class" />;`;

    const names = classNamesIn("sample.tsx", code);

    expect(names).toEqual(["flex", "font-normal", "rounded-xs", "bg-red-500", "group/a"]);
    expect(withoutCss(system, names)).toEqual(["font-normal", "rounded-xs", "bg-red-500"]);
  });

  it("covers the basic components", () => {
    expect(files).toEqual(
      expect.arrayContaining(
        ["alert", "badge", "button", "skeleton"].map((name) => `src/shared/ui/${name}.tsx`),
      ),
    );
  });

  it.each(files)("%s: every class resolves to CSS", (path) => {
    const names = classNamesIn(path, readFileSync(path, "utf8"));

    // A screen can be made of components only. A component without classes was not read correctly.
    if (path.startsWith("src/shared/ui/")) expect(names.length).toBeGreaterThan(0);
    expect(withoutCss(system, names)).toEqual([]);
  });

  it.each(files)("%s: no raw colour, size or font value", (path) => {
    const code = readFileSync(path, "utf8");
    const rawValues = classNamesIn(path, code).filter((name) => /-\[|-\(/.test(name));

    expect(rawValues).toEqual([]);
    expect(code).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:oklch|rgba?|hsla?)\(|\b\d+(?:px|rem)\b/i);
  });
});
