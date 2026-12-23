# ADR-0001: Tech stack

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
Luddy is a Chrome extension without a server. The approved design uses shadcn/ui on Radix, Tailwind CSS v4 and Inter, including inside LinkedIn's page. The workflow's default stack is Next.js with PostgreSQL. The MVP must fit one implementation cycle and run offline in development.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **WXT 0.21.5 on Vite 8** | Builds every extension entry point, manifest and development reload from one config; has a testing mode; active releases; built the pinned stack in a trial [L6] | Below version 1.0; one more layer over Vite |
| CRXJS 3.0.0 on Vite | Thin plugin, reads a plain manifest | More wiring by hand for injected scripts and build modes; not tried here |
| Plain Vite with several builds | No extension framework to depend on | We would write and maintain the manifest, reload and multi-build scripts |
| Plasmo 0.90.5 | Extension framework with React support | Last release May 2025; its future is unclear |
| Next.js and PostgreSQL (workflow default) | Matches the standards' examples | Needs a server; adds a place where post text and keys could collect; does not produce an extension |

UI library: React 19 was chosen over Preact and over no framework because shadcn/ui and Radix target React. The size cost falls only after a click (ADR-0007). Vendor SDKs are covered in ADR-0005.

## Decision
We will use WXT 0.21.5 with `@wxt-dev/module-react` 1.2.2 and Vite 8.4.4, because it gives a working multi-entry build with little code of our own.

| Area | Pinned version |
|---|---|
| Language and runtime | TypeScript 6.0.3 (strict), Node 24, pnpm 10.34.5 |
| UI | React and React DOM 19.3.1, radix-ui 1.8.4, Tailwind CSS and `@tailwindcss/vite` 4.3.5, tw-animate-css 1.5.0, lucide-react 1.93.0, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.3, `@fontsource-variable/inter` 5.3.2. shadcn components are copied in with CLI 4.24.1 |
| Forms and validation | react-hook-form 7.93.0, `@hookform/resolvers` 7.0.21, zod 4.6.7 |
| Streaming | eventsource-parser 4.1.3 |
| Tests | Vitest and `@vitest/coverage-v8` 5.1.2, jsdom 31.3.0, Testing Library (react 16.3.3, dom 10.4.2, user-event 14.6.15), fake-indexeddb 6.2.9, `@playwright/test` 1.66.0, `@axe-core/playwright` 4.14.1 |
| Quality | ESLint 9.39.5, typescript-eslint 8.76.0, eslint-plugin-jsx-a11y 6.10.2, eslint-plugin-react-hooks 7.1.1, eslint-plugin-no-unsanitized 4.1.5, Prettier 3.10.3, size-limit and `@size-limit/file` 14.3.0, lighthouse 13.8.0 |
| Types | `@types/react` 19.3.4, `@types/react-dom` 19.3.0, `@types/chrome` 0.3.10, `@types/node` 24.19.5 |

All exist on npm and were at least 7 days old on the date above. TypeScript 7 and ESLint 10 wait for plugin support. Next.js, a database, an auth library and TanStack Query are not used, because there is no server.

Tokens: `scripts/build-tokens.mjs` turns `design/tokens.json` into two CSS files, one in rem for extension pages and one in px for the shadow root.

## Consequences
- Positive: one package and one language; no hosting cost; no server that could leak data.
- Negative / trade-offs: no central place to fix or switch off a released version. Dependence on WXT, limited by calling `chrome.*` directly in product code.
- Follow-ups: T-001 scaffolds this set and commits the lock file. ESLint, Vitest, size-limit and the shadcn CLI have not been run together yet. Two development-only packages use MPL-2.0; they are not shipped.
