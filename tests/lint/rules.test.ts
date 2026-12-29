import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

// The samples are not files on disk, so rules that need type information are left out for them.
const boundaryLinter = new ESLint({
  cwd: ROOT,
  overrideConfig: [
    {
      ...tseslint.configs.disableTypeChecked,
      languageOptions: { parserOptions: { projectService: false } },
    },
  ],
});
const typedLinter = new ESLint({ cwd: ROOT });

async function lint(filePath: string, code: string, linter = boundaryLinter): Promise<string[]> {
  const [result] = await linter.lintText(code, { filePath });
  return (result?.messages ?? []).map(({ ruleId, message }) => `${ruleId}: ${message}`);
}

/** The first call loads the configuration and every plugin. That is no part of the first sample. */
const CONFIG_LOAD_LIMIT_MS = 30_000;
beforeAll(async () => {
  await lint("src/shared/lib/sample.ts", "");
}, CONFIG_LOAD_LIMIT_MS);

const DRAFT_UI = "src/features/drafting/ui/sample.tsx";
const IN_PAGE_UI = "src/features/in-page/ui/sample.ts";
const ADAPTER = "src/features/in-page/infrastructure/linkedin/sample.ts";
const DOMAIN = "src/features/drafting/domain/sample.ts";
const LIB = "src/shared/lib/sample.ts";

type Sample = [name: string, filePath: string, code: string, message: string];

const REJECTED: Record<string, Sample[]> = {
  "LinkedIn markup stays in the adapter folder (NR-012)": [
    ["class selector", LIB, `export const s = ".feed-shared-update-v2";`, "LinkedIn markup"],
    ["data attribute", IN_PAGE_UI, `export const s = "[data-urn]";`, "LinkedIn markup"],
    [
      "template",
      LIB,
      "export const s = (id: string) => `urn:li:activity:${id}`;",
      "LinkedIn markup",
    ],
    [
      "page query beside the adapter",
      IN_PAGE_UI,
      `export const box = document.querySelector("[role=textbox]");`,
      "page adapter",
    ],
    [
      "page query in the trigger script",
      "src/entrypoints/trigger.ts",
      `export const box = document.body.closest("form");`,
      "page adapter",
    ],
  ],
  "only src/shared/net uses the network": [
    ["fetch", LIB, `export const r = fetch("https://a.invalid");`, "guarded fetch"],
    ["fetch by reference", LIB, `export const send = fetch;`, "guarded fetch"],
    ["globalThis.fetch", LIB, `export const r = globalThis.fetch("/a");`, "guarded fetch"],
    ["XMLHttpRequest", LIB, `export const r = new XMLHttpRequest();`, "guarded fetch"],
    ["WebSocket", LIB, `export const r = new WebSocket("wss://a.invalid");`, "guarded fetch"],
    ["sendBeacon", LIB, `navigator.sendBeacon("/a");`, "guarded fetch"],
  ],
  "only the worker reaches the vault": [
    [
      "alias import",
      DRAFT_UI,
      `import { openVault } from "@/shared/storage/vault";\nopenVault();`,
      "service worker",
    ],
    [
      "relative import",
      "src/features/providers/application/sample.ts",
      `import { openVault } from "../../../shared/storage/vault";\nopenVault();`,
      "service worker",
    ],
    ["re-export", LIB, `export { openVault } from "../storage/vault";`, "service worker"],
    ["dynamic import", LIB, `export const v = import("../storage/vault");`, "service worker"],
    [
      "page code that imports a worker module",
      DRAFT_UI,
      `import { handlers } from "../worker";\nhandlers();`,
      "service worker",
    ],
  ],
  "state is only in IndexedDB and storage.session (NR-126)": [
    ["local", LIB, `void chrome.storage.local.get("a");`, "storage.session"],
    ["sync", LIB, `void chrome.storage.sync.get("a");`, "storage.session"],
    ["computed", LIB, `void chrome.storage["local"].get("a");`, "storage.session"],
    [
      "destructured",
      LIB,
      `const { local } = chrome.storage;\nvoid local.get("a");`,
      "storage.session",
    ],
    ["localStorage", LIB, `localStorage.setItem("a", "b");`, "storage.session"],
  ],
  "nothing activates a page control (AC-008c, NR-105)": [
    ["click()", IN_PAGE_UI, `export const a = (e: HTMLElement) => e.click();`, "R-008"],
    ["optional click", IN_PAGE_UI, `export const a = (e?: HTMLElement) => e?.click();`, "R-008"],
    ["computed click", IN_PAGE_UI, `export const a = (e: HTMLElement) => e["click"]();`, "R-008"],
    [
      "borrowed click",
      IN_PAGE_UI,
      `export const a = (e: HTMLElement) => HTMLElement.prototype.click.call(e);`,
      "R-008",
    ],
    ["submit()", ADAPTER, `export const a = (f: HTMLFormElement) => f.submit();`, "R-008"],
    [
      "requestSubmit()",
      ADAPTER,
      `export const a = (f: HTMLFormElement) => f.requestSubmit();`,
      "R-008",
    ],
    [
      "dispatchEvent",
      ADAPTER,
      `export const a = (e: Element) => e.dispatchEvent(new Event("input"));`,
      "R-008",
    ],
    [
      "click() in the card script",
      "src/entrypoints/card.tsx",
      `export const a = (e: HTMLElement) => e.click();`,
      "R-008",
    ],
    [
      "click() in the in-page domain folder",
      "src/features/in-page/domain/sample.ts",
      `export const a = (e: HTMLElement) => e.click();`,
      "R-008",
    ],
  ],
  "no HTML or code from text (NR-115)": [
    [
      "innerHTML with a variable",
      LIB,
      `export const a = (e: Element, t: string) => { e.innerHTML = t; };`,
      "no-unsanitized/property",
    ],
    [
      "innerHTML with a fixed text",
      LIB,
      `export const a = (e: Element) => { e.innerHTML = "<b></b>"; };`,
      "as text",
    ],
    [
      "insertAdjacentHTML",
      LIB,
      `export const a = (e: Element, t: string) => { e.insertAdjacentHTML("beforeend", t); };`,
      "no-unsanitized/method",
    ],
    [
      "dangerouslySetInnerHTML",
      DRAFT_UI,
      `export const A = ({ t }: { t: string }) => <p dangerouslySetInnerHTML={{ __html: t }} />;`,
      "as text",
    ],
    [
      "dangerouslySetInnerHTML in an object",
      DRAFT_UI,
      `export const props = { dangerouslySetInnerHTML: { __html: "" } };`,
      "as text",
    ],
    ["eval", LIB, `export const a = (t: string): unknown => eval(t);`, "no-eval"],
    ["new Function", LIB, `export const a = new Function("return 1");`, "no-new-func"],
  ],
  "user text comes from src/shared/i18n (NR-015)": [
    ["element text", DRAFT_UI, `export const A = () => <p>Draft a comment</p>;`, "src/shared/i18n"],
    ["fragment text", DRAFT_UI, `export const A = () => <>Entwurf</>;`, "src/shared/i18n"],
    ["string expression", DRAFT_UI, `export const A = () => <p>{"Draft"}</p>;`, "src/shared/i18n"],
    ["template", DRAFT_UI, "export const A = () => <p>{`Draft`}</p>;", "src/shared/i18n"],
    [
      "conditional text",
      DRAFT_UI,
      `export const A = ({ on }: { on: boolean }) => <p>{on ? "On" : null}</p>;`,
      "src/shared/i18n",
    ],
    [
      "text attribute",
      DRAFT_UI,
      `export const A = () => <input aria-label="Post text" />;`,
      "src/shared/i18n",
    ],
  ],
  "domain folders are plain rules": [
    ["React", DOMAIN, `import { useState } from "react";\nuseState();`, "Domain code"],
    [
      "React type",
      DOMAIN,
      `import type { ReactNode } from "react";\nexport type A = ReactNode;`,
      "Domain code",
    ],
    ["chrome", DOMAIN, `export const id = chrome.runtime.id;`, "Domain code"],
    ["globalThis.chrome", DOMAIN, `export const id = globalThis.chrome.runtime.id;`, "Domain code"],
    ["user interface", DOMAIN, `import { a } from "../ui/card";\na();`, "Domain code"],
    [
      "chrome in the in-page domain folder",
      "src/features/in-page/domain/sample.ts",
      `export const id = chrome.runtime.id;`,
      "Domain code",
    ],
  ],
  "general rules": [
    ["console", LIB, `console.log("a");`, "no-console"],
    ["any", LIB, `export const a = (b: any): unknown => b;`, "no-explicit-any"],
    [
      "click on a plain element",
      DRAFT_UI,
      `export const A = () => <div onClick={() => {}} />;`,
      "jsx-a11y/",
    ],
    [
      "hook in a condition",
      DRAFT_UI,
      `import { useState } from "react";\nexport function A({ on }: { on: boolean }) { if (on) useState(0); return null; }`,
      "react-hooks/rules-of-hooks",
    ],
    [
      "function over 50 lines",
      LIB,
      `export function a(): void {\n${"  void 0;\n".repeat(60)}}`,
      "max-lines-per-function",
    ],
    ["file over 800 lines", LIB, "export {};\n".repeat(801), "max-lines"],
    [
      "nesting over 4 levels",
      LIB,
      `export const a = (b: boolean) => { if (b) { if (b) { if (b) { if (b) { if (b) { void 0; } } } } } };`,
      "max-depth",
    ],
  ],
};

const ACCEPTED: [name: string, filePath: string, code: string][] = [
  [
    "a LinkedIn selector in the adapter",
    ADAPTER,
    `export const s = document.querySelector("[data-urn]");`,
  ],
  [
    "fetch in src/shared/net",
    "src/shared/net/sample.ts",
    `export const r = fetch("https://a.invalid");`,
  ],
  ["storage.session", LIB, `void chrome.storage.session.get("a");`],
  [
    "the vault in the background script",
    "src/entrypoints/background.ts",
    `import { openVault } from "@/shared/storage/vault";\nopenVault();`,
  ],
  [
    "the vault in a feature's worker module",
    "src/features/providers/worker.ts",
    `import { openVault } from "@/shared/storage/vault";\nopenVault();`,
  ],
  [
    "the vault's type for a handler that is given a vault",
    "src/features/providers/application/sample.ts",
    `import type { Vault } from "@/shared/storage/vault";\nexport type A = Vault;`,
  ],
  [
    "text from the resources and a symbol without letters",
    DRAFT_UI,
    `export const A = ({ label }: { label: string }) => <p className="text-sm">{label} ·</p>;`,
  ],
  [
    "click() on Luddy's own download link",
    "src/features/usage/ui/sample.ts",
    `export const a = (e: HTMLAnchorElement) => e.click();`,
  ],
  [
    "a simulated click in a test",
    "src/features/in-page/ui/sample.test.ts",
    `export const a = (e: HTMLElement) => e.click();`,
  ],
];

describe.each(Object.entries(REJECTED))("%s", (_group, samples) => {
  it.each(samples)("rejects %s", async (_name, filePath, code, message) => {
    expect(await lint(filePath, code)).toContainEqual(expect.stringContaining(message));
  });
});

describe("allowed code", () => {
  it.each(ACCEPTED)("accepts %s", async (_name, filePath, code) => {
    expect(await lint(filePath, code)).toEqual([]);
  });
});

/**
 * The first of these loads the whole TypeScript program, which grows with the project: 8 s alone on
 * four cores, and more than 30 s on the CI runner, where the other tests run beside it.
 */
const PROGRAM_LOAD_LIMIT_MS = 90_000;

describe("lint setup", { timeout: PROGRAM_LOAD_LIMIT_MS }, () => {
  it.each([
    ["no-floating-promises", "const work = async () => Promise.resolve();\nwork();\n"],
    ["no-implied-eval", 'setTimeout("a()", 1);\n'],
  ])("applies %s, which needs type information", async (rule, code) => {
    const messages = await lint("src/shared/lib/assert-never.ts", code, typedLinter);

    expect(messages).toContainEqual(expect.stringContaining(rule));
  });

  it("finds a written reason beside every disabled rule", () => {
    const files = globSync("{src,scripts,tests}/**/*.{ts,tsx,mjs}", { cwd: ROOT });
    const directive = new RegExp(String.raw`eslint-${"disable"}(?!.*--\s*\S{3,}).*`);

    const withoutReason = files.filter((file) =>
      directive.test(readFileSync(`${ROOT}/${file}`, "utf8")),
    );

    expect(files.length).toBeGreaterThan(0);
    expect(withoutReason).toEqual([]);
  });
});
