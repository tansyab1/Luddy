import { defineConfig, globalIgnores } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import noUnsanitized from "eslint-plugin-no-unsanitized";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/**
 * Architecture boundaries (architecture §5, constitution §1).
 *
 * A later block replaces the options of an earlier one, so every block lists all of its groups.
 * @typedef {{ selector: string, message: string }[]} SyntaxGroup
 */

/** @type {(selectors: string[], message: string) => SyntaxGroup} */
const forbid = (selectors, message) => selectors.map((selector) => ({ selector, message }));

/** `object.name` and `object["name"]`. @type {(names: string) => string[]} */
const member = (names) => [
  `MemberExpression[computed=false][property.name=/^(${names})$/]`,
  `MemberExpression[computed=true][property.value=/^(${names})$/]`,
];

const NETWORK_MESSAGE = "Use the guarded fetch in src/shared/net: it is the only way out.";
const STORAGE_MESSAGE = "Use IndexedDB or storage.session: pages can change other stores (NR-126).";
const WORKER_MESSAGE = "Only the service worker may use this. Ask it by message (ADR-0003).";
const DOMAIN_MESSAGE = "Domain code is plain rules: no React, no chrome.*, no outer layer.";
const TEXT_MESSAGE = "User text belongs in src/shared/i18n (NR-015).";
const TEXT_ATTRIBUTES =
  "aria-label|aria-description|aria-roledescription|aria-valuetext|alt|label|placeholder|title";

const NETWORK = forbid(member("sendBeacon"), NETWORK_MESSAGE);
const STORAGE = forbid(
  [
    ...member("local|sync").map((selector) => `${selector}[object.property.name='storage']`),
    ...member("local|sync").map((selector) => `${selector}[object.name='storage']`),
    "VariableDeclarator[init.property.name='storage'] > ObjectPattern > Property[key.name=/^(local|sync)$/]",
  ],
  STORAGE_MESSAGE,
);
const WORKER_ONLY = forbid(
  ["ImportExpression[source.value=/(^|\\u002F)(storage\\u002F|worker$)/]"],
  WORKER_MESSAGE,
);
const HTML = forbid(
  [
    ...member("innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment"),
    "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    "Property[key.name='dangerouslySetInnerHTML']",
  ],
  "Show content as text, never as HTML (NR-115).",
);
const LITERAL_TEXT = forbid(
  [
    "JSXText[value=/\\p{L}/u]",
    ":matches(JSXElement, JSXFragment) > JSXExpressionContainer > Literal[value=/\\p{L}/u]",
    ":matches(JSXElement, JSXFragment) > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression) > Literal[value=/\\p{L}/u]",
    ":matches(JSXElement, JSXFragment) > JSXExpressionContainer TemplateElement[value.raw=/\\p{L}/u]",
    `JSXAttribute[name.name=/^(${TEXT_ATTRIBUTES})$/] > Literal[value=/\\p{L}/u]`,
  ],
  TEXT_MESSAGE,
);
const LINKEDIN_MARKUP_PATTERN =
  "/\\.(artdeco|comments-|entity-|feed-|msg-|ql-|social-|update-components)|data-urn|urn:li:/";
const LINKEDIN_MARKUP = forbid(
  [
    `Literal[value=${LINKEDIN_MARKUP_PATTERN}]`,
    `TemplateElement[value.raw=${LINKEDIN_MARKUP_PATTERN}]`,
  ],
  "LinkedIn markup belongs in src/features/in-page/infrastructure/linkedin (NR-012).",
);
const PAGE_QUERIES = forbid(
  member("querySelector|querySelectorAll|closest|matches|getElementsBy(ClassName|Name|TagName)"),
  "Only the page adapter searches LinkedIn's page (NR-012).",
);
const HOST_CONTROLS = forbid(
  member("click|submit|requestSubmit|dispatchEvent"),
  "Luddy never activates a control in the page (R-008).",
);
const CHROME_IN_DOMAIN = forbid(member("chrome"), DOMAIN_MESSAGE);

const ALWAYS = [...STORAGE, ...HTML, ...LITERAL_TEXT, ...NETWORK];
const EVERYWHERE = [...ALWAYS, ...WORKER_ONLY, ...LINKEDIN_MARKUP];
const IN_PAGE = [...EVERYWHERE, ...PAGE_QUERIES, ...HOST_CONTROLS];

/** @type {(groups: SyntaxGroup) => ["error", ...SyntaxGroup]} */
const syntax = (groups) => ["error", ...groups];

const STORAGE_GLOBALS = ["localStorage", "sessionStorage"].map((name) => ({
  name,
  message: STORAGE_MESSAGE,
}));
const NETWORK_GLOBALS = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource"].map((name) => ({
  name,
  message: NETWORK_MESSAGE,
}));

/** @type {(globals: { name: string, message: string }[]) => ["error", object]} */
const globals = (list) => ["error", { globals: list, checkGlobalObject: true }];

const WORKER_IMPORTS = [
  { regex: "(^|/)storage(/|$)", message: WORKER_MESSAGE, allowTypeImports: true },
  { regex: "(^|/)worker$", message: WORKER_MESSAGE },
];
const OUTER_LAYER_IMPORTS = [
  { regex: "^(react|react-dom|radix-ui|lucide-react|wxt)(/|$)", message: DOMAIN_MESSAGE },
  { regex: "(^|/)(ui|application|infrastructure)/", message: DOMAIN_MESSAGE },
];

/** Code that runs in the service worker only. */
const WORKER_FILES = [
  "src/entrypoints/background.ts",
  "src/features/*/worker.ts",
  "src/shared/messaging/{gate,jobs}.ts",
  "src/shared/storage/**/*.ts",
];
const TEST_FILES = ["tests/**/*.{ts,tsx,mjs}", "**/*.test.{ts,tsx}"];

export default defineConfig(
  globalIgnores([
    ".claude/",
    ".output/",
    ".tools/",
    ".vitest/",
    ".wxt/",
    "coverage/",
    "playwright-report/",
    "test-results/",
  ]),
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "max-depth": ["error", 4],
      "max-lines": ["error", 800],
      "max-lines-per-function": ["error", 50],
      "no-console": "error",
      "no-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [
      jsxA11y.flatConfigs.recommended,
      reactHooks.configs.flat.recommended,
      noUnsanitized.configs.recommended,
    ],
    rules: {
      "no-restricted-globals": globals([...NETWORK_GLOBALS, ...STORAGE_GLOBALS]),
      "no-restricted-syntax": syntax(EVERYWHERE),
      "@typescript-eslint/no-restricted-imports": ["error", { patterns: WORKER_IMPORTS }],
    },
  },
  {
    files: WORKER_FILES,
    rules: {
      "no-restricted-syntax": syntax([...ALWAYS, ...LINKEDIN_MARKUP]),
      "@typescript-eslint/no-restricted-imports": "off",
    },
  },
  {
    files: ["src/shared/net/**/*.ts"],
    rules: { "no-restricted-globals": globals(STORAGE_GLOBALS) },
  },
  {
    files: ["src/features/in-page/**/*.{ts,tsx}", "src/entrypoints/{trigger,card,font}.{ts,tsx}"],
    ignores: ["src/features/in-page/worker.ts"],
    rules: { "no-restricted-syntax": syntax(IN_PAGE) },
  },
  {
    files: ["src/features/in-page/infrastructure/linkedin/**/*.ts"],
    rules: { "no-restricted-syntax": syntax([...ALWAYS, ...WORKER_ONLY, ...HOST_CONTROLS]) },
  },
  {
    files: ["src/features/*/domain/**/*.ts"],
    rules: {
      "no-restricted-globals": globals([
        ...NETWORK_GLOBALS,
        ...STORAGE_GLOBALS,
        { name: "chrome", message: DOMAIN_MESSAGE },
      ]),
      "no-restricted-syntax": syntax([...EVERYWHERE, ...CHROME_IN_DOMAIN]),
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [...WORKER_IMPORTS, ...OUTER_LAYER_IMPORTS] },
      ],
    },
  },
  {
    files: ["src/features/in-page/domain/**/*.ts"],
    rules: { "no-restricted-syntax": syntax([...IN_PAGE, ...CHROME_IN_DOMAIN]) },
  },
  {
    // Command-line tools report through the console.
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
  {
    // Tests start local servers, simulate the page and the person, and group many cases.
    files: TEST_FILES,
    rules: {
      "max-lines-per-function": "off",
      "no-restricted-globals": "off",
      "no-restricted-syntax": "off",
      "@typescript-eslint/no-restricted-imports": "off",
    },
  },
);
