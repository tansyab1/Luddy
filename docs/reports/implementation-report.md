# Implementation Report — Luddy (MVP, milestones M0 to M6)

| Field | Value |
|---|---|
| Period | 2026-12-23 → not finished. The end date is filled in with T-087 |
| Commit range | Not known yet: the conductor commits. Filled in with T-087 |
| CI run | Not run. CI needs a push to GitHub by the project owner |

This report grows with each task. So far it covers T-001 to T-005.

## 1. Task status
No pull requests exist, so the PR column says "none". Every test file named here was run and seen to fail before the code was written.

| Task | Requirement | Status | PR | RED evidence | GREEN evidence |
|---|---|---|---|---|---|
| T-001 | NR-013, NR-123 | done | none | `pnpm exec vitest run tests/setup src/shared/lib`: `Cannot find module './assert-never'`; network guard `5 failed \| 1 passed (6)`, "fetch failed" instead of "Tests may only use loopback" | `pnpm test`: `8 passed (8)`. Clean install, format, typecheck and build exit 0 |
| T-002 | R-008, NR-012, NR-015, NR-105, NR-115, NR-126 | done | none | `pnpm exec vitest run tests/lint` with a parser-only configuration: `58 failed \| 10 passed (68)` | `pnpm test`: `76 passed (76)`; `pnpm lint` exit 0. A real file with `f.submit()` in the in-page folder made `pnpm lint` exit 1 (AC-008c) |
| T-003 | NR-004, NR-010 | done | none | `pnpm exec vitest run scripts/build-tokens.test.ts` with an empty build: `25 tests \| 23 failed` | Same command: `25 passed (25)`. A changed output file made the check exit 1 and name the file |
| T-004 | NR-004 | done | none | `pnpm exec vitest run scripts/check-contrast.test.ts` with an empty check: `9 failed (9)` | Same command: `9 passed (9)`; `pnpm tokens:check`: `Contrast: 194 pairs pass WCAG 2.2 AA.` |
| T-005 | R-030, NR-013 | done | none | `pnpm exec vitest run src/shared/config` with empty modules: `35 failed (35)` | Same command: `35 passed (35)`. `LUDDY_GEMINI=maybe pnpm build` exits 1 and names the variable |

**Files**

| Task | Files |
|---|---|
| T-001 | `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `wxt.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `src/entrypoints/background.ts`, `src/shared/lib/assert-never.ts` and test, `tests/setup/network-guard.ts` and test, `tests/setup/dom.ts` |
| T-002 | `eslint.config.js`, `tests/lint/rules.test.ts`, `tests/lint/eslint-plugins.d.ts` |
| T-003 | `scripts/build-tokens.mjs` and test, `scripts/token-tree.mjs`, `scripts/token-format.mjs`, `src/shared/styles/tokens.extension.css`, `src/shared/styles/tokens.in-page.css` |
| T-004 | `scripts/check-contrast.mjs` and test |
| T-005 | `src/shared/config/build-settings.ts` and test, `src/shared/config/build-parts.ts`, `src/shared/config/limits.ts` and test, `.env.example`, `wxt.config.ts`, `vitest.config.ts` |

## 2. Checks actually run
State after T-005, on the development machine, 2026-12-23.

| Check | Command | Result | Output / log |
|---|---|---|---|
| Install | `pnpm install --frozen-lockfile` | pass | Exit 0. All ADR-0001 versions installed as pinned |
| Format | `pnpm format:check` | pass | All matched files use Prettier code style |
| Lint | `pnpm lint` | pass | 0 errors, 0 warnings |
| Typecheck | `pnpm typecheck` | pass | 0 errors |
| Tokens | `pnpm tokens:check` | pass | 194 pairs pass WCAG 2.2 AA |
| Unit + integration | `pnpm test` | pass | 7 files, 146 passed, 0 failed, 2.53 s |
| Coverage | `pnpm test:coverage` | pass | Lines 99.57%, branches 94.01%, of the whole code base |
| E2E | `pnpm test:e2e` | not run | The harness is T-014 |
| Accessibility (axe) | `pnpm test:a11y` | not run | No user interface yet |
| Build | `pnpm build` | pass | 729 B in total. Size budgets: not run, `.size-limit.json` is T-007 |
| Secret scan | `pnpm secrets:scan` | not run | The installer is T-007 |
| Dependency audit | `pnpm audit:deps` | fail | 0 critical, 2 high, 4 moderate, all in one package. See §6 |

During T-001 to T-003 the parts of `pnpm verify:quick` that did not exist yet were not run: lint in T-001, the token check in T-001 and T-002, the contrast check in T-001 to T-003. Since T-004 the whole command passes.

## 3. Acceptance criteria status
| Requirement | Criteria met? | Evidence |
|---|---|---|
| R-008 | partial | AC-008c: `tests/lint/rules.test.ts`. AC-008a and AC-008b come with later tasks |
| R-030 | partial | Build parts are validated, and left-out code is dropped: `src/shared/config/build-settings.test.ts`. The screens come with later tasks |

All other requirements: not started, or only prepared. The full table is filled in with T-087.

## 4. Design system conformance
- Hardcoded visual values found: none in code. There is no user interface yet. `scripts/check-contrast.mjs` holds the four assumed LinkedIn colours of design-system §2, only for the calculation.
- New components/variants added to DS: none.
- Visual regression: not run. It starts with T-077.

## 5. Deviations from spec
Nobody has approved these. They are listed for the conductor and the project owner.

| Item | Deviation | Reason | Approved by |
|---|---|---|---|
| T-001 offline rule | The first RED run of the network guard sent one real request to `https://example.com` and tried `http://192.168.0.1`. The network was allowed only for installing packages. Nothing about Luddy was sent | The guard did not exist yet and the samples were reachable addresses. They were replaced at once by reserved ones (`.invalid`, `192.0.2.1`) | not approved |
| T-001 files | `tests/setup/` added | The task asks for a Vitest setup that blocks `fetch` but lists no place for it. `dom.ts` removes rendered components after each test | not approved |
| T-003 files | `scripts/token-tree.mjs` and `scripts/token-format.mjs` added | T-004 reads tokens in the same way; one file would have mixed three jobs | not approved |
| T-005 files | `vitest.config.ts` changed | Unit tests need the same compile-time constants as a build | not approved |

## 6. Known issues & risks
- **Dependency audit fails (high).** `domutils` 3.2.2 comes in through `wxt > linkedom > htmlparser2`. The fix is in 4.1.0, a new major version. It runs only at build time and is not in the package. `pnpm verify` and the CI security job stay red until this is settled.
- The storage rule allows only worker files to import `src/shared/storage`. Application code gets the vault or a repository passed in, and may import its types.
- Tailwind's own colours, text sizes, radii, shadows and breakpoints are switched off. A class outside the design system, such as `bg-red-500` or `font-normal`, has no effect and gives no error.
