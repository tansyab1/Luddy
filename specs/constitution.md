# Project Constitution — Luddy

Non-negotiable engineering principles for this project. Inherits `standards/`; overrides below must cite an ADR or the approved document that holds the decision.

## 1. Principles
1. Spec-driven: no code without an approved requirement and task.
2. Test-first: RED → GREEN → REFACTOR for every task (`standards/testing.md`).
3. Design-system-only UI: tokens and DS components (`standards/design-system.md`).
4. Accessible by default: WCAG 2.2 AA (`standards/accessibility.md`).
5. Secure by default: `standards/security.md`, ASVS L2 where it applies to a client-only app (threat model §6).
6. Simplicity: smallest solution that meets the spec; no speculative abstractions.
7. **The person acts, not Luddy.** No code path activates a LinkedIn control, sends page text without a user action, or repeats a paid request.
8. **One place for power.** Only the service worker decrypts keys, writes state or calls the network. Everything passes the message gate and the guarded fetch.
9. **Contracts first.** `src/shared/messaging/contracts.ts` and the provider schemas are written and tested before the features that use them.
10. **Offline and synthetic.** Development and tests never contact linkedin.com or a real provider, and never use a real key, account, post or name.
11. **Code decides about evidence.** A verdict or source is shown only if code can trace it to a search response.
12. **Approvals belong to the project owner.** R1, R6, Q7, Q8, C1 and S1 are open. No agent, test or script writes an approval into `release/policy.json`. A missing approval means the part, or the package, is not released.

## 2. Stack & tooling (exact commands)
Stack: ADR-0001 (WXT 0.21.5, Vite 8.4.4, React 19.3.1, TypeScript 6.0.3 strict, Tailwind 4.3.5, shadcn/ui on Radix, Zod 4.6.7, Vitest 5.1.2, Playwright 1.66.0, ESLint 9.39.5, Prettier 3.10.3). Node 24 and pnpm 10.34.5; both are installed on the development machine (Node v24.24.0). Versions are pinned exactly.

All commands run from the repository root. T-001 creates every script in `package.json`. No project script has been run, because no project code exists; only the two gitleaks calls were tried, with the downloaded 8.30.1 binary on this repository.

| Check | Command | Notes |
|---|---|---|
| Install | `pnpm install --frozen-lockfile` | Without `--frozen-lockfile` only when a task changes dependencies |
| Test browsers | `pnpm browsers:install` | Pinned Chromium and Chrome for Testing 116.0.5845.96 |
| Development | `pnpm dev` | Extension, synthetic page and mock provider |
| Format | `pnpm format:check` | Fix with `pnpm format` |
| Lint | `pnpm lint` | |
| Typecheck | `pnpm typecheck` | |
| Unit/integration tests | `pnpm test` | Includes contract and injection tests; alone: `pnpm test:contract`, `pnpm test:injection` |
| Coverage (≥ 80% diff) | `pnpm test:coverage` | Thresholds in §3 |
| E2E | `pnpm test:e2e` | Current Chromium and the production build. Leaves out `@nightly`, `@perf` and `@visual`; includes `@a11y` |
| E2E on Chrome 116 | `pnpm test:e2e:116` | Leaves out `@nightly`, `@perf` and `@visual` too: screenshots exist only for the pinned Chromium |
| Accessibility scan | `pnpm test:a11y` | axe; the `@a11y` tests alone |
| Visual regression | `pnpm test:visual` | Pinned Chromium only |
| Performance | `pnpm test:perf` | |
| Lighthouse | `pnpm test:lighthouse` | Lighthouse 13.8.0 on the production build |
| Nightly 240 s job | `pnpm test:e2e:nightly` | Both browsers |
| Build | `pnpm build` | Production code, every part included, never packaged. `pnpm build:e2e` makes the test build, `pnpm build:all` both |
| Token build | `pnpm tokens:build` | |
| Token check | `pnpm tokens:check` | Stale output or a contrast pair below AA fails |
| Bundle sizes | `pnpm size` | |
| Manifest | `pnpm check:manifest` | |
| Secret scan | `pnpm secrets:scan` | gitleaks 8.30.1 over history and files. `pnpm secrets:install` downloads it with a checksum and does nothing if it is there |
| Dependency audit | `pnpm audit:deps` | |
| Release check | `pnpm check:release --channel beta` or `pnpm check:release --channel public` | Fails closed (R-035) |
| Release package | `pnpm release:package --channel beta` or `pnpm release:package --channel public` | Runs the release check first; the only command that makes a package |
| Before every commit | `pnpm verify:quick` | |
| Before a milestone ends | `pnpm verify` | |

**Exact content of each script** (`scripts` in `package.json`). Every script that needs a build makes it first, so each one runs alone on a clean checkout after install and, for browser tests, `pnpm browsers:install`.

```json
{
  "postinstall": "wxt prepare",
  "browsers:install": "playwright install chromium && node scripts/install-browsers.mjs",
  "dev": "node scripts/dev.mjs",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "lint": "eslint . --max-warnings 0",
  "typecheck": "wxt prepare && tsc --noEmit",
  "test": "vitest run",
  "test:contract": "vitest run tests/contract",
  "test:injection": "vitest run tests/injection",
  "test:coverage": "vitest run --coverage",
  "build": "wxt build --mode production",
  "build:e2e": "wxt build --mode e2e",
  "build:all": "pnpm build:e2e && pnpm build",
  "tokens:build": "node scripts/build-tokens.mjs",
  "tokens:check": "node scripts/build-tokens.mjs --check && node scripts/check-contrast.mjs",
  "test:e2e": "pnpm build:all && playwright test --project=chromium --project=production-build --grep-invert \"@nightly|@perf|@visual\"",
  "test:e2e:116": "pnpm build:all && playwright test --project=chrome-116 --grep-invert \"@nightly|@perf|@visual\"",
  "test:a11y": "pnpm build:e2e && playwright test --project=chromium --grep @a11y",
  "test:visual": "pnpm build:e2e && playwright test --project=chromium --grep @visual",
  "test:perf": "pnpm build:e2e && playwright test --project=chromium --grep @perf",
  "test:e2e:nightly": "pnpm build:e2e && playwright test --project=chromium --project=chrome-116 --grep @nightly",
  "test:lighthouse": "pnpm build && node tests/lighthouse/run.mjs",
  "size": "pnpm build && size-limit",
  "check:manifest": "pnpm build:all && node scripts/check-manifest.mjs",
  "secrets:install": "node scripts/install-gitleaks.mjs",
  "secrets:scan": "pnpm secrets:install && .tools/gitleaks git --redact --no-banner . && .tools/gitleaks dir --redact --no-banner .",
  "audit:deps": "pnpm audit --audit-level high",
  "check:release": "node scripts/check-release.mjs",
  "release:package": "node scripts/package-release.mjs",
  "verify:quick": "pnpm format:check && pnpm lint && pnpm typecheck && pnpm tokens:check && pnpm test",
  "verify": "pnpm verify:quick && pnpm test:coverage && pnpm size && pnpm check:manifest && pnpm audit:deps && pnpm secrets:scan && pnpm test:e2e"
}
```

**Practical notes**
- Commands that use the network: install, browser and gitleaks download, and the audit. All tests run without it.
- Branded Google Chrome no longer accepts `--load-extension`, and snap Chromium is confined. The suite therefore uses Playwright's Chromium and Chrome for Testing. Installed Chrome is for the manual smoke test only.
- Ollama is not installed. It is represented by the mock.
- CI has not run and cannot run until the owner pushes the repository to GitHub.

## 3. Quality thresholds
- Coverage: ≥ 80% diff coverage, lines and branches. As all code is new, the threshold is set on the whole code base, which is at least as strict. Not counted: `src/entrypoints/**` start-up files, generated files, tests and type-only files. After the first release a later task may add a true diff check.
- 100% lines and branches: `src/shared/messaging/gate.ts`, `src/shared/storage/vault.ts`, `src/shared/net/**`, `src/features/providers/domain/**`, `src/features/research/domain/**`, `src/features/privacy-data/application/**`, `scripts/check-release.mjs`.
- Performance budgets, gzipped where a size, from architecture §8:

| Item | Budget |
|---|---|
| Trigger script | ≤ 25 KB, hard limit 60 KB |
| Card script; font script; service worker | ≤ 150 KB; ≤ 200 KB; ≤ 120 KB |
| Side panel and app page, each | JS ≤ 300 KB, CSS ≤ 50 KB |
| Trigger on the fixture feed | No task > 50 ms, added CLS < 0.01 |
| Loading state after activation | ≤ 200 ms |
| Own overhead per request | p95 ≤ 300 ms over 50 mock runs |
| Extension pages | LCP < 2.5 s, FCP < 1.5 s, CLS < 0.1, INP < 200 ms, TBT < 200 ms, Lighthouse performance ≥ 90 |

- Accessibility: axe 0 serious/critical; Lighthouse a11y ≥ 95; every colour pair in design-system §2 passes.
- Injection set: ≥ 30 cases, 0 failures.
- LinkedIn control activations in tests: 0. Unexpected network requests in tests: 0.
- Unit and contract suite under 60 s; end-to-end suite under 10 minutes per browser.
- Flaky tests: no automatic retries (`retries: 0`). `standards/testing.md` §6 applies.
- Dependency audit: 0 critical/high at release.
- Files at most 800 lines, functions at most 50 lines, nesting at most 4 (ESLint).

## 4. Overrides of standards
| Standard section | Override | ADR |
|---|---|---|
| Workflow default stack; `coding-standards.md` §8 (TanStack Query for server state) | WXT extension without a server; no Next.js, database or TanStack Query. State is asked from the worker by message | ADR-0001; architecture §8 "State" |
| `design-system.md` §0, Inter through `next/font` | Inter from the package: `@fontsource-variable/inter` on extension pages, font bytes in a script inside the page | ADR-0001, ADR-0007 |
| `coding-standards.md` §2, environment variables | Build parts and mode are validated when the build starts. No required environment variables. User settings live in IndexedDB | ADR-0003; architecture §8 "Configuration & secrets" |
| `security.md` §5, CSP | `style-src 'unsafe-inline'` because Radix adds style elements; scripts stay `'self'`. `connect-src https:` stays open and the guarded fetch narrows it. HSTS, cookies, CSRF, CORS and server headers: N/A, no server | Architecture §8 "Content security policy"; threat model §6 (V3); ADR-0005 for the guarded fetch |
| `security.md` §8, central logs and alerts | None, because there is no telemetry. Local, content-free diagnostics only | Architecture §8 "Observability"; threat model §6 (V16) |
| `performance.md` §3, retries with backoff | No automatic retries at all: each could cost the user money (FR-23) | ADR-0005 "Context"; architecture §7.2 |
| `performance.md` §1, mobile p75 field data | Lab values on desktop with the mock. Luddy has no telemetry and no mobile version | Architecture §8 "Performance budgets"; PRD NG4, NG5 |
| `testing.md` §2, visual widths 320/768/1024/1440 | Kept for extension pages. Side panel at 320 and 400; card in containers of 288, 400 and 560 px | Design system §9 |

**Fixed choices**
- Dependency audit: `pnpm audit` is the pnpm form of the audit that `security.md` §7 asks for, so it is not an override (architecture §9).
- shadcn CLI 4.24.1 with Radix, `cssVariables: true`, base colour `mauve`, then Luddy's tokens. Style: the CLI's current Radix style that is not deprecated. Its exact name can be read only when the CLI runs. The CLI writes it into `components.json` in T-010, which is the pin; this document is not edited for it.
- File names in kebab-case, also for components. React components in PascalCase inside.
- Conventional Commits with `Refs: T-…`. The build branch is `build/luddy`; the conductor commits.
