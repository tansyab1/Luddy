import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./support/fixtures";
import { TEST_LIMITS_KEY } from "../../src/shared/config/test-limits-key";

const PRODUCTION = fileURLToPath(new URL("../../.output/production/chrome-mv3", import.meta.url));

test("the production build has no way to shorten a time limit", () => {
  const scripts = readdirSync(PRODUCTION, { recursive: true, encoding: "utf8" }).filter((name) =>
    name.endsWith(".js"),
  );

  expect(scripts.length).toBeGreaterThan(0);
  for (const name of scripts) {
    expect(readFileSync(join(PRODUCTION, name), "utf8"), name).not.toContain(TEST_LIMITS_KEY);
  }
});

/**
 * zod can make code from a schema, and asks first whether it may. Luddy sets `jitless`, so neither
 * part is reached (`contracts.test.ts`). These words of the library are the only ones let through.
 */
const ZOD = [
  /if\([\w$]+\.jitless\|\|typeof navigator<`u`&&navigator\?\.userAgent\?\.includes\(`Cloudflare`\)\)return!1;try\{return Function\(``\),!0\}catch\{return!1\}/g,
  /=Function,[\w$]+=this\?\.content\?\?\[``\];return new [\w$]+\(\.\.\.Object\.keys\(this\.closed?/g,
];
const withoutZod = (text: string) => ZOD.reduce((rest, words) => rest.replace(words, ""), text);

const readAll = (kinds: RegExp) =>
  readdirSync(PRODUCTION, { recursive: true, encoding: "utf8" })
    .filter((name) => kinds.test(name))
    .map((name) => ({ name, text: readFileSync(join(PRODUCTION, name), "utf8") }))
    .map(({ name, text }) => ({ name, text: withoutZod(text) }));

/** NR-115. Code from a text, code from another place, and the way back to the source. */
const FORBIDDEN = {
  eval: /(?<![\w$.])eval\s*\(/,
  "code from a text": /(?<![\w$.])(?:new\s+)?Function\s*\(\s*["'`]/,
  "another name for the maker of code": /=\s*(?:globalThis\.|window\.|self\.)?Function\s*[,;)]/,
  "a timer with a text": /\bset(?:Timeout|Interval)\s*\(\s*["'`]/,
  "remote script": /(?:\bimport\s*\(?|\bfrom|importScripts\s*\()\s*["'`](?:https?:)?\/\//,
  "remote script or style in a page":
    /<(?:script|link|iframe)\b[^>]*(?:src|href)=["']?(?:https?:)?\/\//i,
  "source map": /[#@]\s*sourceMappingURL=/,
} as const;

for (const [name, pattern] of Object.entries(FORBIDDEN)) {
  test(`no file of the production build has ${name} (NR-115)`, () => {
    const files = readAll(/\.(js|html|css)$/);

    expect(files.length).toBeGreaterThan(0);
    expect(files.filter(({ text }) => pattern.test(text)).map((file) => file.name)).toEqual([]);
  });
}

test("the scan sees each fault", () => {
  const faults: Readonly<Record<keyof typeof FORBIDDEN, string>> = {
    eval: 'let a=eval("1")',
    "code from a text": 'new Function("return 1")',
    "another name for the maker of code": "e=Function,t=1;new e(t)",
    "a timer with a text": 'setTimeout("go()",1)',
    "remote script": 'import("https://a.example/x.js")',
    "remote script or style in a page": '<script src="//a.example/x.js">',
    "source map": "//# sourceMappingURL=a.js.map",
  };
  for (const [name, pattern] of Object.entries(FORBIDDEN)) {
    expect(faults[name as keyof typeof FORBIDDEN], name).toMatch(pattern);
  }
});

test("no source map is packed", () => {
  expect(readdirSync(PRODUCTION, { recursive: true, encoding: "utf8" }).join()).not.toContain(
    ".map",
  );
});

test("Chrome refuses to make code from a text, in a page and in the worker (SR-15)", async ({
  context,
  extensionId,
  worker,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html`);
  // In a timer: a debugger may make code while its own call runs, whatever the policy says.
  const attempt = () =>
    new Promise<string>((resolve) => {
      setTimeout(() => {
        try {
          resolve(String(Reflect.construct(Function, ["return 1"])));
        } catch (error) {
          resolve((error as Error).name);
        }
      });
    });

  expect(await page.evaluate(attempt)).toBe("EvalError");
  expect(await worker.evaluate(attempt)).toBe("EvalError");
});
