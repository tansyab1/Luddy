# Implementation Report — Luddy (MVP, milestones M0 to M6)

| Field | Value |
|---|---|
| Period | 2026-12-23 → 2026-12-29 |
| Commit range | From the first commit of branch `build/luddy` to 51b2bb6. The commits after the failed gate review of 9519e6f: de1cc2b, e0a9a2f, eb8eb60, db0c9da, 529012f, 6ca8931, b0e22cb, e6a84b6, a88b523, ab848b9, 5ff0990, 48cc683, 2cae822, d598d6a, 8772c44 and 51b2bb6. This report was finished in a commit of its own after them, which changes documents only |
| CI run | **Green on 9eefbd7:** run 52528715185 of pull request 1, all 8 jobs. The two runs before it were red, see section 2. The results below are local runs unless they name CI |

**In short.** All 87 tasks are built. Every check passed on fresh clones of 462ce7a in its first run. Only the time limit of the lint tests (51b2bb6) and reports are newer, and CI is green on them (section 2): format, lint, types, tokens, unit with coverage, sizes, manifest, audit, secret scan, the browser suites on Chromium and Chrome 116, the suite of the first release, pictures, performance, Lighthouse and nightly (section 2). Three gate reviews failed, of 9519e6f, 529012f and b0e22cb; the fourth, of a88b523, passed. Seven commits with code or tests are newer than that review: ab848b9, which a separate security reviewer read, 5ff0990 with the mark that the owner chose, 48cc683, which fixes what that reviewer found and whose behaviour QA tried, 2cae822, which fixes five findings of QA, d598d6a, which fixes one that 2cae822 had brought in, and 8772c44 and 51b2bb6, which change tests only. The major findings are dealt with: every changed draft keeps its addresses, a link that a model makes up becomes a gap whatever signs it holds, and every deviation in section 5 names who approved it. In-page mode has an open security blocker and is not in the first release. No package can be made: the owner has approved nothing in `release/policy.json`. Nothing was tried with a real provider or with LinkedIn, and CI has never run.

**How to read it.** The first part of section 2 is the run on the final code. Results without a named run come from the run of T-087 on 53931b7. Every other number, above all the RED and GREEN columns of section 1, comes from the earlier run in which that task was built. The full history with every review, screenshot note and old check result is in [implementation-history.md](implementation-history.md); nothing was dropped from it.

"Against the mock" means: a made-up provider on this computer answered. "On made-up pages" means: a page written for the tests stood in for LinkedIn. No real provider, no real Ollama, no search service and no LinkedIn page was ever used.

## 1. Task status
All 87 tasks of `specs/tasks.md` are listed. The PR column says "none", because the tasks were built without pull requests of their own. Pull request 1 holds all of them, and CI is green on it.

| Task | Requirement | Status | PR | RED evidence | GREEN evidence |
|---|---|---|---|---|---|
| T-001 | NR-013, NR-123 | done | none | `pnpm exec vitest run tests/setup src/shared/lib`: `Cannot find module './assert-never'`; network guard `5 failed \| 1 passed (6)`, "fetch failed" instead of "Tests may only use loopback" | `pnpm test`: `8 passed (8)`. Clean install, format, typecheck and build exit 0 |
| T-002 | R-008, NR-012, NR-015, NR-105, NR-115, NR-126 | done | none | `pnpm exec vitest run tests/lint` with a parser-only configuration: `58 failed \| 10 passed (68)` | `pnpm test`: `76 passed (76)`; `pnpm lint` exit 0. A real file with `f.submit()` in the in-page folder made `pnpm lint` exit 1 (AC-008c) |
| T-003 | NR-004, NR-010 | done | none | `pnpm exec vitest run scripts/build-tokens.test.ts` with an empty build: `25 tests \| 23 failed` | Same command: `25 passed (25)`. A changed output file made the check exit 1 and name the file |
| T-004 | NR-004 | done | none | `pnpm exec vitest run scripts/check-contrast.test.ts` with an empty check: `9 failed (9)` | Same command: `9 passed (9)`; `pnpm tokens:check`: `Contrast: 194 pairs pass WCAG 2.2 AA.` |
| T-005 | R-030, NR-013 | done | none | `pnpm exec vitest run src/shared/config` with empty modules: `35 failed (35)` | Same command: `35 passed (35)`. `LUDDY_GEMINI=maybe pnpm build` exits 1 and names the variable |
| Audit fix | NR-123 | done | none | `pnpm audit --audit-level high`: `6 vulnerabilities found`, `4 moderate \| 2 high`, exit 1 | `pnpm audit:deps`: `No known vulnerabilities found`, exit 0. Clean install, build and a build that parses the two HTML pages work in a fresh copy |
| T-006 | NR-010, NR-014, NR-108, NR-115, NR-122 | done | none | `pnpm exec vitest run scripts/check-manifest.test.ts` with an empty check: `21 failed \| 3 passed (24)` | Same command: `24 passed (24)`. `pnpm check:manifest` exit 0; after adding `tabs` to the built manifest the check exits 1 and names the field |
| T-007 | NR-013, NR-123 | done | none | `pnpm exec vitest run scripts/install-gitleaks.test.ts scripts/ci-workflow.test.ts` with empty files: `11 failed \| 1 passed (12)` | Same command: `12 passed (12)`. `pnpm secrets:scan` exit 0; `.tools/gitleaks dir` exits 1 on a temporary folder with a made-up key, 0 on a clean one |
| T-008 | R-014, R-027, NR-102, NR-103 | done | none | `pnpm exec vitest run src/shared/messaging` with empty schemas: the contract file fails to load (`Cannot read properties of undefined (reading 'requests')`), and `tsc` reports 22 type errors | Same command: all pass, `tsc` 0 errors |
| T-009 | R-023, NR-004, NR-015 | done | none | `pnpm exec vitest run src/shared/i18n` with empty modules: `37 failed \| 7 passed (44)` | Same command: `44 passed (44)` |
| T-010 | NR-004 | done | none | `pnpm exec vitest run src/shared/ui src/shared/lib/cn.test.ts` with empty components: `45 failed \| 6 passed (51)`. After looking at the page, two tests were made stricter: `6 failed \| 21 passed (27)` | `51 passed (51)`, then `37 passed (37)` in `src/shared/ui`. axe on the gallery: 0 findings in light and dark |
| T-011 | NR-004 | done | none | `pnpm exec vitest run src/shared/ui/forms.test.tsx` with empty components: `36 failed (36)`. After the browser check one more: page reachable behind an open list, `1 failed \| 36 passed (37)` | `37 passed` in the file, `114 passed (114)` in `src/shared/ui`. axe in the browser: 0 serious or critical, also with the list open |
| T-012 | NR-004 | done | none | `pnpm exec vitest run src/shared/ui/structure.test.tsx` with empty components: `20 failed (20)`. After the browser check: arrow of an open row not at the edge, `1 failed \| 19 passed (20)` | `20 passed (20)`. axe with an open dialog: 0 serious or critical |
| T-013 | NR-008, NR-013 | done | none | `pnpm exec vitest run tests/mock-provider` with a server that does not listen: `29 failed (29)` | Same command: `29 passed (29)` |
| T-014 | R-008, NR-008, NR-013, NR-014 | done | none | Installer: `7 failed (7)`. Time limits: `9 failed (9)`. `playwright test --project=chromium` without host mapping and guard: `17 failed, 5 passed`, among them "Expected to fail, but passed" | Installer `7 passed (7)`, time limits `9 passed (9)`. `pnpm test:e2e`: `47 passed, 7 skipped`; `pnpm test:e2e:116`: `32 passed`. With the guard's `throw` removed, its three tests fail again |
| T-015 | NR-002, NR-003, NR-004, NR-014 | done | none | `pnpm exec vitest run scripts/ci-workflow.test.ts` with an empty `nightly.yml`: `8 failed \| 9 passed (17)` | Same command: `17 passed (17)`. The three `--pass-with-no-tests` commands exit 0 here. CI itself: green on 9eefbd7 |
| T-016 | R-016, R-017, R-019, R-025, NR-107, NR-126 | done | none | `pnpm exec vitest run src/shared/storage src/shared/config/limits.test.ts` with empty modules: `41 failed \| 16 passed (57)`, for example "expected null to be 'given'" | `vitest run src/shared/storage src/shared/config`: `87 passed (87)`. Survives a real worker restart in Chromium and Chrome 116 |
| T-017 | R-019, R-022, NR-006, NR-116, NR-117 | done | none | `vitest run src/shared/storage/vault.test.ts` with an empty vault: `50 failed (50)` | `vitest run src/shared/storage`: `91 passed (91)`. `vault.ts`: 100% lines and branches. In both browsers `exportKey` fails with `InvalidAccessError` |
| T-018 | R-033, NR-009, NR-119 | done | none | `vitest run src/shared/storage/session-store.test.ts` with an empty store: `28 failed \| 1 passed (29)`; the one that passed is a type test, for which `tsc` reported errors. Later one more, a damaged order list: `1 failed \| 29 passed (30)` | `vitest run src/shared/storage`: `121 passed (121)` |
| T-019 | R-032, R-034, NR-101, NR-102, NR-103, NR-107 | done | none | `vitest run src/shared/messaging src/shared/lib src/features` with empty modules: `253 failed \| 509 passed (762)`. Chrome 116: `worker error: TypeError: URL.canParse is not a function` | `vitest run src/shared src/features`: `1093 passed (1093)`. `gate.ts`: 100% lines and branches. `playwright test security-core` in Chromium and Chrome 116: `14 passed` |
| T-020 | NR-008, NR-109, NR-116, NR-121 | done | none | `vitest run src/shared/net` with empty modules: `91 failed (91)` | Same command: `91 passed (91)`. `src/shared/net`: 100% lines and branches. `playwright test security-core` in both browsers: `16 passed` |
| Review fixes, T-016 to T-020 | NR-006, NR-008, NR-101, NR-107, NR-109, NR-116 | done, one decision open | none | `vitest run src/shared/net/streams.test.ts -t "tiny pieces"`: `2 failed \| 2 passed`, 104.7 s and 219.1 s of processor time. `vitest run` for address, gate and vault: `44 failed \| 308 passed (352)`. Details in the history | `vitest run src/shared/net`: `95 passed (95)`, the same two in under 1 s. Address, gate and vault: `353 passed (353)`. `playwright test security-core smoke` in Chromium 160 and Chrome 116: `60 passed` |
| Leftover of T-017 (`deleteSecret`) | NR-006 | done | none | `vitest run src/shared/storage/vault.test.ts`: `2 failed \| 73 passed` | Same command: `75 passed` |
| T-021 | R-023, NR-003, NR-121 | done | none | `jobs.test` and `use-job.test`: module missing; `gate.test`: `1 failed \| 243 passed`. Later cases: `2 failed \| 42 passed` (late result after a stop, closed port), `4 failed \| 89 passed` (provider in E4) | `vitest run src/shared/messaging`: 8 files, `795 passed`. The job port also answers in the real browser |
| T-022 | R-019, R-023, R-031, NR-110, NR-120, NR-121 | done | none | Three files failed: modules missing. `worker.test`: `9 failed` (`lendKey` missing) | `vitest run src/features tests/contract`: `170 passed` (includes T-023 and `state.get`). Mock provider only |
| T-023 | R-020, NR-109, NR-127 | done | none | `destination.test`: module missing; `isLoopback`: 6 failed | Same files and `src/shared/net`: `297 passed`. Domain and net: 100% lines and branches |
| T-024 | R-018, R-020, R-024, R-031, NR-004 | done | none | `source-compositions.test`: cannot resolve `./destination-line` | `vitest run src/shared/ui src/shared/i18n`: `182 passed`. Gallery axe tests pass |
| T-025 | R-016, R-034, NR-004 | done | none | `app.test`, `use-state.test`, `routes.test`, `stored-destination.test`: modules missing; `state.get`: 5 failed. In the browser: axe `region` on the skip link (2 failed), wrong font and 12px text (1 failed) | Unit tests of these files pass. `playwright test app-page`: `6 passed` |
| T-026 | R-016, R-025, R-034, NR-107 | done | none | `worker.test`, `disclosure-step.test`: `17 failed \| 1 passed` | All pass. The install-event tests in `tests/wiring/background.test.ts` were written after the code, so they have no RED of their own; with the subscribers taken out the one for a new installation fails, and those for updates pass, because they expect nothing to happen. `playwright test onboarding`: install tab, agree, "Not now", policy page |
| T-027 | R-017, R-030 | done | none | `mode-step.test`, `worker.test`: `15 failed` | `284 passed` over mode, consent, wiring, shared UI and texts. In-page words in the worker of a build without that mode: `1 failed \| 34 passed`, then `35 passed`, and such a build holds none of them. **Chrome's own permission prompt: proven by unit test only** |
| T-028 | R-019, R-020, NR-006, NR-102 | done | none | Worker part and `provider-forms`: modules missing | Worker part `959 passed`; `connect-provider.test` `29 passed`. `playwright test onboarding`: key saved, tested with the mock, field empty, key not in `chrome.storage`; E1 with one request |
| T-029 | R-024, R-033, R-034, NR-004 | done | none | `panel.test`: cannot resolve `./panel`. In the browser: axe `region` on the skip link (2 failed) | `300 passed` over entry points, panel, wiring, shared UI and texts. The `workspace.get` and `setPanelBehavior` tests were written together with the code and were not seen to fail first; they fail under mutations of that code |
| T-030 | R-004, R-005, NR-110, NR-111 | done | none | `text.test`, `drafts.test`: modules missing. "sold it.In 2020" was taken for an address: `1 failed \| 53 passed` | `vitest run src/features/drafting`: `81 passed` |
| T-031 | R-004, R-005, R-006, R-023 | done | none | `vitest run` for the drafting worker and `tests/wiring/drafting.test.ts`: `9 failed \| 1 passed`; `draft-jobs.test`: "Cannot find module './draft-jobs'". The one that passed is the refusal without consent, which the gate already gave | `npx vitest run --project node src/features/drafting src/features/providers tests/wiring`: 15 files, `265 passed` |
| T-032 | R-004, R-006, R-009, R-018, R-020, R-023 | done | none | `draft-tab.test`: "./use-draft-work" could not be resolved. `panel.test`: `1 failed \| 19 passed` | `npx vitest run --project dom src/features/drafting src/entrypoints src/shared`: 9 files, `194 passed` |
| T-033 | R-016, R-017, R-034 | done | none | `finish-setup.test`, `app.test`: `8 failed \| 20 passed` | `npx vitest run --project dom src/features src/entrypoints`, three times: `129 passed` each |
| T-034 | R-004, R-009, R-016, R-017, R-018, R-034, NR-013 | done | none | `slice.spec.ts` against a build of dcc1cba, Chromium: `6 failed \| 1 passed`; the refusal after "Not now" already worked. `dev.test`: "Cannot find module './dev.mjs'"; later `2 failed \| 9 passed` for the two faults found by running it | `playwright test --project=chromium --project=chrome-116 slice --repeat-each=10`: `140 passed`. `vitest run scripts/dev.test.ts`: `11 passed` |
| T-035 | R-019, NR-110, NR-121 | done | none | Contract, mock and format tests: `58 failed \| 77 passed (135)` | Same files green; the full unit run below includes them. `providers.spec.ts` in Chromium passes for Anthropic |
| T-036 | R-019, R-030, NR-120, NR-121 | done | none | `gemini.test.ts`: `58 failed (58)` | `299 passed` in 8 files. `gemini-build.test.ts`: `2 passed`. A real build with `LUDDY_GEMINI=off`: no built file holds `generativelanguage`, `googleapis`, `x-goog-api-key`, `v1beta/interactions`, `system_instruction`, `interaction.completed` or `step.delta`, while `api.anthropic.com` is found |
| T-037 | R-019, R-020, R-021, R-031, NR-127, NR-128 | done | none | Contract: `56 failed \| 164 passed \| 9 skipped`. Application tests: `15 failed \| 24 passed` | `2300 passed, 9 skipped`, and one count in `time-limits.test.ts` that was then corrected. `providers.spec.ts`: "Stays on this device" is shown for a local model |
| T-038 | R-019, R-020, NR-116, NR-127 | done | none | `68 failed \| 399 passed \| 11 skipped (478)` | `2375 passed \| 11 skipped`. The skipped cases belong to the other kind of provider (with or without a key) |
| T-039 | R-018, R-031, NR-128 | done | none | `text-budget.test.ts`: "Cannot find module './text-budget'" | `41 passed` |
| Review of T-026 to T-034 | AC-005d, R-006, R-019, R-033, NR-013 | done | none | See the table "Review of T-026 to T-034" in the history | See the same table |
| T-040 | R-019, R-021, R-030, R-031 | done | none | Worker part: `37 failed \| 192 passed`, 4 files without their module. Forms: `31 failed \| 27 passed`, 3 files without their module | `164 passed` in the folders of the providers and the components; `tests/e2e/ai-services.spec.ts`: 2 passed |
| T-041 | R-019, R-020, R-025 | done | none | Worker part: 2 files without their module. Page: `26 failed` | `1270 passed` (node), `247 passed` (dom); `tests/wiring/messages.test.ts` runs removal and switching through the whole worker |
| T-042 | R-018, R-024, R-031, R-034, NR-107 | done | none | `src/features/panel`: 3 files without their module | `106 passed` with the session store, 8 in `tests/wiring/messages.test.ts`; `tests/e2e/drafting.spec.ts`: a selection reaches the panel, one from `/messaging/` is not stored, a page opens the setup in one tab |
| T-043 | R-010, R-018, R-024, R-031, R-033 | done | none | Worker part: 2 files without their module, 7 tests of `draft-jobs.test.ts` failed. Panel, with T-044: `41 failed \| 3 passed (44)` | Worker part: `2632 passed` over all worker folders. Panel: `371 passed` in the dom project; `tests/e2e/drafting.spec.ts` |
| T-044 | R-005, R-006, R-023, NR-004 | done | none | The same run as T-043. Discarding only the drafts: `1 failed \| 7 passed` in `drafting/worker.test.ts` | The same runs; `460 passed` in the folder. The tests inside a shadow root (`draft-ledger.test.tsx`) were written after the code and passed at once |
| T-045 | R-011, R-012, R-013, R-015, NR-112, NR-113 | done | none | `6 failed (6)`, no tests: the modules did not exist | `87 passed` in 6 files. `research/domain`: 100% lines and branches. The first coverage run had 97.27% of the lines, because `namesOf` had no test |
| T-046 | R-011, R-015, R-023 | done | none | `research-jobs.test.ts` without its module, `1 failed` in the contract tests. Wiring: `1 failed \| 1 passed` | `140 passed` in the research folder and `tests/wiring` |
| T-047 | R-013, R-014, NR-110 | done | none | 2 files without their module | `472 passed \| 11 skipped` in `tests/contract`, `tests/mock-provider` and the research folder |
| T-048 | R-014, R-029, R-030, NR-110 | done, mocks only | none | `search-services.test.ts` without its module, `3 failed` in the bundle test, `1 failed` for the destination line. With the first code a build without the service still held "Tavily" and `published_date` | Service tests pass. The positive half of the bundle test needed the wiring of T-049. In a real `pnpm build` with `LUDDY_SEARCH_SERVICES=none` no file holds `Tavily`, `tavily.com`, `search_depth`, `include_answer` or `published_date` |
| T-049 | R-011, R-012, R-014, R-023, NR-003, NR-107 | done | none | Every test of `search-job.test.ts` and `check-claim.test.ts` failed | `3300 passed \| 11 skipped` over all unit tests |
| T-050 | R-014, R-029, R-030 | done, mocks only | none | Worker: `64 failed \| 3006 passed`. Screen: `29 failed \| 379 passed` | `3070 passed \| 11 skipped` in the node project, then 29 of 29 for ST2 |
| T-051 | R-011, R-013, R-015, R-030, NR-004 | done | none | Both test files of SP2 failed without the module. The first run with the code had 16 failures, among them a heading without a space between "Claim 1:" and the status, two buttons "Change", and a notice that stayed after a refused answer | `476 passed` in the dom project |
| T-052 | R-011, R-012, R-014, R-023, R-031 | done | none | `3 failed \| 36 passed` for the shared parts, then with T-051. Two gaps found on reading the code again: `2 failed \| 31 passed` (a check of one claim that needs the notice, and a notice that covered its own error). Then `1 failed \| 32 passed` for "Claim 5" | `478 passed` in the dom project |
| T-053 | R-005, NR-007, NR-111, NR-112 | done | none | The cases attack code that exists, so RED is shown by removing defences (section 2 of the history). No new weakness was found in Luddy | `74 passed` |
| T-054 | R-008, R-010, R-012, R-015, R-018, R-020, R-023, R-029, R-030, NR-008, NR-009, NR-011, NR-114 | done | none | First run `4 failed \| 49 passed`: all four were faults of the new tests | See section 2 of the history |
| T-055 | R-008, NR-012, NR-013, NR-105 | done | none | `vitest run tests/fixtures`: 1 file failed, "Failed to resolve import ./v1/text-traps" | `126 passed`. The new feed made 2 end-to-end tests fail (its policy blocked a frame) and later `slice.spec.ts`; see section 2 of the history |
| T-056 | R-001, R-002, R-024, NR-012, NR-106 | done | none | `vitest run src/features/in-page`: 1 file failed, module missing; then `1 failed \| 77 passed` (hostile nesting took more than 5 s) | `78 passed (78)` |
| T-057 | R-002, R-003, R-010, NR-009, NR-125 | done | none | `read-post.test.ts`: 1 file failed, module missing; then `2 failed \| 46 passed` | `48 passed`. Clamped text: `insert.spec.ts` in the browser |
| T-058 | R-007, R-008, R-009, NR-015, NR-105 | done | none | `composer.test.ts`: 1 file failed, module missing. `insert.spec.ts` was first run after the code: `2 failed \| 11 passed`, both faults of the test and the fixture | `composer.test.ts` 31 passed; `insert.spec.ts` 13 passed in each of Chromium and Chrome 116 |
| T-059 | R-001, R-002, NR-001, NR-004, NR-104 | done | none | `vitest run src/features/in-page/ui`: 3 files failed, modules missing. `trigger.spec.ts` was first run after the code: `4 failed \| 5 passed`, two of them real faults (dark colours, overlap) | Unit: 40 cases in 3 files. `trigger.spec.ts` 10 passed in each of Chromium and Chrome 116 |
| T-060 | R-001, R-017, R-032 | done | none | Registration module missing; `mode/worker.test.ts` 3 failed; wiring 3 failed; `mode-settings.test.tsx` 13 failed; `without-in-page.test.ts` 1 failed | Mode, texts and wiring passed; `trigger.spec.ts`, `app-page.spec.ts` and `onboarding.spec.ts` 23 passed. Removing `HAS_IN_PAGE &&` makes a test fail |
| T-061 | R-002, R-028, NR-004, NR-104 | done | none | `cards`, `activate`, `font`, `card-place` tests: modules missing; trigger tests 8 failed \| 39 passed; `card-frame.spec.ts` "grows above" 1 failed; two trigger tests 2 failed \| 48 passed | Unit in `src/features/in-page` passed; `card-frame.spec.ts` 6 passed |
| T-062 | R-003 to R-006, R-028 | done | none | `tests/wiring/drafting.test.ts` 2 failed \| 5 passed; `card.test.tsx`: module missing (30 tests) | `src/features` and wiring 1722 passed; `card-insert.spec.ts` shows it in the browser |
| T-063 | R-007, R-009 | done | none | `card-insert.test.tsx` 18 failed \| 2 passed (with T-064); page limit 4 failed \| 839 passed. The browser tests were first run after the code: 2 failed, both faults of the test (an unclear locator) | Unit passed; `card-insert.spec.ts` 7 passed |
| T-064 | R-010 | done | none | See T-063; "one endless sign" 1 failed | Unit passed; `card-reply.spec.ts` 2 passed |
| T-065 | R-020, R-023, R-024, R-028, R-031, R-032 | done | none | 4 failed \| 135 passed. `card-changes.spec.ts` was first run after the code: 2 failed \| 5 passed | Unit 139 passed; `card-changes.spec.ts` 14 passed on both browsers |
| T-066 | R-011, R-017, R-024, R-028, R-032, R-033 | done | none | 19 failed \| 2945 passed. `card-panel.spec.ts` was first run after the code: 2 failed \| 10 passed (with T-065), both wrong expectations of the test | First run 3 failed \| 3464 passed (two timing tests of the trigger, one wait of 1 s under load), then passed; `card-panel.spec.ts` 10 passed on both browsers |
| T-067 | R-001, R-002, R-007, R-008, R-010, R-024, R-028, NR-009, NR-105, NR-106, NR-125 | done on made-up pages | none | Tests only, so there is no failing run for missing code. First run: 2 failed \| 65 passed, both faults of the test (shape of a made-up answer; a wrong expectation of the spy) | `in-page.spec.ts` and `in-page-safety.spec.ts` passed on both browsers |
| T-068 | R-002, NR-102, NR-104, NR-108, NR-126 | done, **but NR-104 has an open release blocker, see H1 in section 6** | H1 | The production test failed before C1 was fixed: the page caught three triggers and the card. The tests of a hostile content script found no fault; first run 2 failed \| 9 passed, both because Chrome leaves out `null` in arguments. Without the check of consent, and without the limit for each minute, the two matching tests fail | `page.production.spec.ts` 2 passed; `hostile-page.spec.ts` passed on both browsers |
| T-069 | R-022, NR-004, NR-117 | done | none | Worker 3 failed \| 25 passed; question before leaving 3 failed \| 21 passed. **No separate failing run for the form:** its tests were written before the components, but first run after them (1 failed \| 90 passed, one real fault) | Worker 28 passed; voice folder 46 passed; leaving 24 passed; `voice.spec.ts` |
| T-070 | R-022, R-031, NR-110 | done | none | Drafts 8 failed \| 577 passed; then the 23 injection cases failed until they expected a voice that is sent. OB4 11 failed \| 2 passed. A later run found a real fault: a failed read of the state threw the typed text away | Drafting 564 passed; OB4 and app page 114 passed; J5 in `side-panel.spec.ts` (its first run failed: the test expected wrong words) |
| T-071 | R-025, R-026, NR-009, NR-119 | done | none | 13 failed \| 43 passed, and one missing module. Two real faults were found on the way: every count was signalled to the LinkedIn pages, and the flag was written without a record | 138 passed in wiring and entry points |
| T-072 | R-016, R-025, NR-004, NR-118 | done | none | Worker: module missing. Screen: 23 failed. State that cannot be read: 1 failed \| 27 passed | Worker 1784 passed with its neighbours; screen 27, then 28 passed; `privacy-data.spec.ts` |
| T-073 | R-025, R-033, NR-117, NR-118 | done | none | `delete-everything.test.ts` and the two screen tests: modules missing. Without each safeguard a test fails: refusing session writes 16, database writes 10, waiting for a write that has begun 1, consent for counts 4, allowing writes after a failure 1, after agreeing 3 | 298 passed in storage and privacy-data; `tests/wiring/delete-everything.test.ts` in both builds; `privacy-data.spec.ts` |
| T-074 | NR-001, NR-002, NR-003 | done | none | Measured first: own overhead p95 2,738 ms of 300 (load 97), trigger 98 ms of 50 (load 121). Count tests 2 failed. CI test 1 failed \| 16 passed | Count tests in 311 passed. **The trigger budget is not reliably shown as met**, the others are: see section 2 of the history. CI test 17 passed |
| T-075 | NR-002, NR-003, NR-004 | done | none | CI test 2 failed \| 15 passed. With a limit of 101 the Lighthouse run ends with exit 1 | 17 passed. Lighthouse 100 and 100 on three pages; nightly 4 passed |
| T-076 | R-006, R-028, NR-004 | done | none | A test shows that each check of the sweep sees its own fault. The sweep found faults of the helpers only, none of the product | `accessibility.spec.ts` and `keyboard.spec.ts` in Chromium and Chrome 116 |
| T-077 | R-028, NR-004 | done | none | CI test 1 failed \| 16 passed. OB2 and ST4 fail if the build looks different | CI test 17 passed. 198 pictures; 23 passed in each of three runs |
| T-078 | NR-005, NR-006, NR-009, NR-102, NR-115, NR-117, NR-119 | done | none | `markers.spec.ts` 1 failed: the voice, the post and an edited draft were in Chrome's profile as plain text. `forms.test.tsx` 2 failed \| 37 passed. Table test: file missing | `markers.spec.ts` 2 passed, `forms.test.tsx` 39 passed, `evidence.test.ts` 3 passed |
| T-079 | R-030, R-035, NR-124 | done | none | `check-release.test.ts` with an empty check: 136 failed \| 2 passed (138). `package-release.test.ts`: 17 failed \| 1 passed (18). It showed a real gap: `LUDDY_CHANNEL=public` could be built without any approval | 138 and 18 passed; `check-release.mjs` 100 % of lines and branches |
| T-080 | R-015, R-017, R-030 | done | none | First run 2 failed, 11 did not run. One was a **fault of the product**: a build without in-page mode still held "Research this post" (RS-21). The other was a fault of the test: builds at the same time wrote the same `.wxt/tsconfig.json`. Later runs: 4 failed \| 9 passed, then 2 failed \| 24 passed, then failures of the test of AC-030d only, all wrong expectations or ways of the test | `build-parts.spec.ts`: 24 passed in both browsers, and the last test 2 passed after its repair. The full run is in section 2 of the history |
| T-081 | R-024, NR-012 | done | none | `sanitize-fixture.test.ts`: 26 failed \| 123 passed with the fixture tests (149). `probe-context-menu.test.ts`: 9 failed \| 1 passed (10) | 149 and 10 passed. The probe itself: Chrome 116 and 160 passed, three times in a row. Its earlier failures were its own faults: an open menu that took the next click, and a click a few pixels below the text. With a wrong menu key it fails |
| T-082 | NR-016 | done; **the evaluations are not run** | none | `evaluation.test.ts` with empty files: 16 failed \| 2 passed (18) | 53 passed (53) |
| T-083 | R-016, NR-010, NR-011 | done, drafts only | none | `release-documents.test.ts`: 28 failed \| 20 passed (48) | 48 passed (48) |
| T-084 | R-026 | done | none | Unit 8 failed \| 23 passed (31), and 2 files failed because the module was missing. Browser, old build: 5 failed. A later run 1 failed \| 362 passed: the test counted one line too few | 197 passed (11 files). Browser: `summary.spec.ts` in Chromium and Chrome 116. 24 new pictures |
| T-085 | R-027, R-031 | done | none | 4 files failed, 3 tests failed \| 667 passed (670). Red runs in between with 29, 28, 28 and 2 failed came from faults of the tests | 1189 passed (42 files) |
| T-086 | R-027 | done in the side panel, **not in the card** (section 5 here) | none | Unit 16 failed \| 3 passed (19). Browser, old build: 7 failed | Unit 3288 passed (89 files). Browser: first 6 failed \| 18 passed, because the test asked for an exact name of a field; then 14 passed in both browsers. 12 new pictures |
| Security review of 657c44b | R-035 | done | none | See the table in the history | See the same table |
| Review of T-040 to T-044 | R-006, R-019 | done | none | See the table "Review of T-040 to T-044" in the history | See the same table |
| Security review of T-035 to T-039 | AC-005d, AC-006c, SR-9, SR-11, SR-21 | done | none | See the table "Security review of T-035 to T-039" in the history | See the same table |
| Unstable test, `finish-setup.test.tsx` | T-033 | fixed | none | Failed once under load in the batch before: it checked a call without waiting | It waits for the call. No time limit was changed |
| Security review of 53931b7 | R-027, R-035, NR-110, NR-111, NR-129 | done | none | 21 tests failed before the code: 18 in 6 files (`18 failed \| 667 passed (685)`) and 3 of the release command (`3 failed \| 41 passed (44)`) | `669 passed (669)` in the release command and `src/features/drafting`; the rest in section 2. `findings`, `security-core` and `drafting` in Chromium: `33 passed`, old pictures unchanged |
| T-087 | NR-005, NR-013, NR-014, NR-123 | done; the red test of `test:e2e:first-release` passed in a later run (section 2) | none | N/A, no new code but one list in `package.json`: `scripts/ci-workflow.test.ts` `1 failed \| 17 passed (18)` | `18 passed (18)`, and section 2 |
| Security review and gate review of 9519e6f | R-027, NR-005, NR-111 | done | none | `vitest run --project node src/features/drafting/domain/withheld-links.test.ts` against the code of 9519e6f: `36 failed \| 10 passed (46)`, for example "expected 'https://example.com:x@1249763844' to be 'https://example.com: x@1249763844'" | Same command: `46 passed (46)`; the rest in section 2 |

### Findings of QA on 48cc683
The findings are in `docs/reports/qa-report.md`. The fixes are in 2cae822.

| Finding | What was done |
|---|---|
| D-001, major: with forced colours a chosen radio button looked like one that is not chosen | The dot is a border now, because browsers drop backgrounds there. RED: the middle of both had the same brightness (`Expected: > 128`, `Received: 0`) |
| D-002, major: text selected in LinkedIn's floating message window is accepted | **Accepted by the owner for the first release on 2026-12-29.** This build cannot see where a selection was made, and nothing is sent before the user drafts |
| D-003, minor: in a reply, "Use new text" emptied the comment that the user had typed | A post that was missing leaves the typed comment. If a post was there, its comment goes with it. RED: `expected '' to be 'The comment I answer.'` |
| D-004, minor: the warning about a writing sample was not announced for three new drafts | It is announced with the name of the draft. RED: `expected 'Three drafts are ready.' to match …`. A closed draft still shows no sign of it |
| D-005, minor: the two answers of OB1 were not of equal size | They are, at every width. RED: 230 and 106 px |
| D-006, minor: the unused permission `scripting`, and code for it in the worker | The owner agreed on 2026-12-29 to remove it. It needs an approved change of NR-108: `openspec/changes/first-release-documents/proposal.md` |
| D-007 to D-009, minor | **Open**, see the QA report |
| D-010, minor (tests): the command for the first release leaves files out | Named here: it leaves out drafting, research, slice, security-core, search-settings, providers, smoke, hostile-page and harness, and Chrome 116. They set up parts that this build does not have, or run in the full build |
| D-011, minor (tests): the dialog test took the wrong button | It waits for the button in the dialog. The fault was in the test, not in Luddy |

40 stored pictures were made again, for the buttons of OB1 and the dots; ten others that differed by noise only were put back.

QA looked again at 2cae822 and at 462ce7a:

| Finding | What was done |
|---|---|
| D-004, the rest: a closed draft shows no sign of the warning | **Open**, minor |
| D-012, minor: with forced colours only bold type marks the current tab | **Open** |
| D-013, minor, brought in by 2cae822: a changed draft could announce "Three drafts are ready" again | Fixed in d598d6a: the announcement keeps the set as it arrived. RED: `expected 'Three drafts are ready. Add insight: …' to be 'Three drafts are ready.'` |
| D-014, minor: "New drafts" after drafts from a finding leaves the finding out and does not say so | **Open.** No criterion covers it |
| D-015, minor (tests): a lint test reached its limit on the CI runner | Fixed in 51b2bb6, see section 2 |

### Review of ab848b9, and the new mark
A separate security reviewer compared a88b523 and ab848b9. The fixes are in 48cc683.

| Finding | What was done |
|---|---|
| Medium, new in ab848b9: a changed draft could lose the end of the user's own address if another name was glued to it, as in `https://x.io/(a)mine.com:80详情.中国` | An address goes on to the end of what begins in it. The reviewer's probe on the new code, 36,970 drafts: no address lost, and nothing worse than on a88b523 |
| Low to medium, older: a scheme behind a port stood free when the name before it was taken out, as in `evil.zip:80javascript:alert(1)` | The second look finds everything that the first one finds |
| Low, older: a cut address in `a.com)www.example.orgé.com`, and rare names in full-width letters that stayed | Closed by the same two changes |
| Cosmetic: a space more or less where research took an address out | Nothing changed |

RED for these fixes, `web-addresses.test.ts` and `withheld-links.test.ts`: `10 failed \| 422 passed (432)`; two of the ten, with made-up parts, asked for too much and were corrected afterwards. GREEN, whole suite: `5413 passed \| 11 skipped (5424)`. The reviewer found no ordinary sentence that lost a word, and the time stays linear up to 500,000 characters.

**The mark.** The owner chose direction A of `design/logo` on 2026-12-29 (5ff0990). RED `1 failed (1)`, then green. 128 stored pictures were made again: the conductor compared all of them with the old ones, and they differ in the mark only, apart from at most 14 pixels by at most 5 of 255 steps. The pictures alone had not noticed the new mark, because it is smaller than their tolerance of 1 %; `luddy-mark.test.tsx` holds the shape now.

### Fourth gate review, of a88b523
Result PASS with six minor findings. The fix of the first is in ab848b9, **after the review**.

| Finding | What was done |
|---|---|
| 1, minor: in research texts, words on both sides of a removed address could join to a new one: `evil .com and a.com` became `evil.com and` | A removed address leaves a space, and only marks at the end of a word move to the word before them. The same in search queries. Tests with made-up parts showed more of this kind, also in drafts: `a.comhttps:x@1249763844` left `a.com`. A word that still holds an address after the first one is taken out now goes as a whole. RED on the code of a88b523, `web-addresses.test.ts` and research `text.test.ts`: `9 failed \| 380 passed (389)`; four cases were added after that run. GREEN, whole suite: `5402 passed \| 11 skipped (5413)` |
| 2, minor: inexact words about the red tests, and unstable tests without a name to watch them | Corrected; the tests are listed in section 6 |
| 3, minor: `/mynetwork` and `custom-invite` are not confirmed | Confirmed by the owner on 2026-12-29 (section 6) |
| 4, minor: approved documents with old statements | **Open.** They need one approved change before a release (section 6) |
| 5 and 6, minor: letters directly before `ws:` or `ftp:` stay; rare needless gaps such as "FTP:21" | Accepted by the reviewer, nothing changed |

A probe of the conductor, not in the repository, cleaned 307,000 texts of made-up parts as a draft, a research text and a query. No address stayed. 40,000 repeated parts took at most 0.45 s.

### Third gate review, of b0e22cb
Result FAIL with one major finding. The fix is in e6a84b6.

| Finding | What was done |
|---|---|
| 1, major: `https://'@1249763844/login` in the answer of a model did not become a gap, in new and in changed drafts | Behind a scheme everything up to the next space is an address now, whatever sign comes first. While fixing it, two more ways were found and closed: the same without slashes (`https:x@1249763844`), and an address of the user with signs and `@` behind it in the texts of research, which keep the user's addresses by the same list. In the tests the URL parser is the judge, not a list of signs. RED on the old code, `web-addresses.test.ts` and `draft-jobs.test.ts`: `71 failed \| 438 passed (509)`. GREEN, whole suite: `5388 passed \| 11 skipped (5399)` |
| 2, minor: the red run on 6ca8931 had two causes, and the files of a RED run were not named | Both corrected in this report |
| 3, minor: `/mynetwork` and `custom-invite` are not confirmed | Confirmed by the owner on 2026-12-29 (section 6) |
| 4, minor: approved documents with old statements | **Open.** They need one approved change before a release (section 6) |

Beyond the tests in the repository, a probe of the conductor made 396,000 answers for new drafts and research texts, and 191,000 for changed drafts. No made-up link with a host stayed. The probe is not in the repository. One thing is left alone: letters directly before a scheme, such as `xws:x@1249763844`. The URL parser reads the whole word as another scheme without a host.

### Second gate review, of 529012f
Result FAIL with one major finding. The fixes are in 6ca8931.

| Finding | What was done |
|---|---|
| 1, major: in a draft without source links, a model could make the user's own address lead to another server, for example with `(x)@1249763844` behind it | Every changed draft takes the way that drafts with source links took: the model gets no address, and code puts each one back unchanged. RED on the old code, in `withheld-links.test.ts`, `draft-jobs.test.ts`, `findings-input.test.ts` and `disclosure.test.tsx`: `106 failed \| 111 passed (217)`. Some of these tests were corrected after that run; the reviewer got `104 failed` with the three files about drafts. GREEN: 217 of 217, and `5289 passed \| 11 skipped` for the whole suite. The cases are two addresses, 17 signs and three endings through the real job, and made-up drafts through the job with and without source links |
| 2, minor: three outdated places in this report | Corrected |
| 3, minor: two consent texts with one version | Each has its own, 2 and 3. After an update to a build with the other text the consent is asked again, also from in-page to side panel only; `build-parts.spec.ts` shows it |
| 4, minor: "Private pages" was accepted by the conductor; T-014 had no date | Confirmed by the owner on 2026-12-29; the date is there |
| 5, minor: the privacy policy draft named only the page with invitations | It names My Network and the page for a note |
| 6, minor: approved documents with old statements | **Open.** They need one approved change before a release (section 6) |

A draft of nothing but links that the user typed cannot be changed any more, and says so. Before, it was sent.

### Independent review of e0a9a2f, eb8eb60 and db0c9da
A reviewer that had not written the code read the three commits on 2026-12-29. No critical and no high finding. The fixes are in 529012f; each got its failing test first: `6 failed | 151 passed`, then `5183 passed | 11 skipped` for the whole suite.

| Finding | What was done |
|---|---|
| Medium 1: "Use new text", chosen while a request ran, lost the new text | The question is hidden while a request runs and comes back afterwards |
| Medium 2: `/mynetwork/`, `/mynetwork/grow/` and `/preload/custom-invite/` can show the note of an invitation, and were public | All of `/mynetwork` and `custom-invite` are private now. What LinkedIn shows there was not looked at |
| Low 1: the question also came if only the task had been changed | It needs typed words now |
| Low 2: the question can come for typed text that was stored a moment before | **Left as it is.** Nothing is lost, the user has one question too many |
| Low 3: the warning about a repeated sample was not announced | It is announced after a change of the draft. For three new drafts it stands in the description of the field only |

### Security review and gate review of 9519e6f
M and "low" are findings of the security review, "gate" those of `docs/reports/gates/implementation.md`.

| Finding | What was done |
|---|---|
| M1, and gate 1 (major): text that the model writes against a mark becomes a part of the address, and `[link 1]:x@1249763844` even leads to another server | Two steps in `withheld-links.ts`, without a list of endings. Only the marks of a sentence may touch a link, and only with a space behind them; all other text gets a space, also the full stops of other scripts. Then the addresses of the finished text are read again. If they are not exactly those of the user's draft, all links that stood between the words go below the draft |
| M2, and gate 5: an address lost its last `)` | A `)` at the end belongs to the address if its `(` is in the address too |
| Low a: `[link 999999]` in a draft led to a mark with seven digits, which stayed in the text | Marks take the first free numbers |
| Low b: in `(see https://a.example.org).Then` the next word travelled with the link | If the sentence opened a bracket before the address, its `)` ends the address. Otherwise the words behind a `)` still travel with it, on purpose: a page could have chosen them |
| Low c: `[link 1](x)` left stray words | The target is dropped. If the user has written the bracket, it stays, with a space |
| Low d: a draft of links only ends in "Luddy could not use this request. Nothing was sent." | Done in db0c9da with a new text that the owner approved on 2026-12-29 |
| No caller for `pendingIntentId` in `session-store.ts` | True, only tests used it. Removed |
| Gate 3: AC-029d had no status | Named at R-029 and in the list of criteria without an ID |
| Gate 4: R-030 was marked "yes" | "partly" then. The owner has decided about the consent text since (section 5) |
| Gate 7: the limit of 60 s for the unit suite was not mentioned | Times in section 2. Met on 529012f with 33 s |
| Gate 8: `asvs-l2.md` said that Luddy writes no file | V5 is corrected and names the tests of the file |
| Gate 9: outdated places | Updated; the red browser runs are kept in the history |
| Gate 2 (major): deviations without an approver | Every entry of section 5 names who approved it. The owner answered on 2026-12-29 |
| Gate 6: tests written after the code | Nothing to repair, as the gate says. The tests for M1, M2 and low a to c failed first |

One test makes 3,000 drafts and answers with a fixed seed and reads the results as a site would: no address is sent, none is lost, changed or new, and the user's words stay.

### Security review of 53931b7
| Finding | What was done |
|---|---|
| 1, medium: a linked home or cache folder hid a `.ignore` above the real place | The build folder is resolved with `realpath` first. A test with a linked cache made a package before, and is refused now |
| 2: a changed draft sent its source links to the model | Code takes the addresses off before the request and puts them back afterwards, each once and as the user left it (`src/features/drafting/domain/withheld-links.ts`). `[` and `]` in an address are written `%5B` and `%5D`, so they are no gap to fill in |
| 3: a link without room was left out silently | One sentence below the heading of the drafts, also announced, and again when the panel is opened later. axe finds nothing at 320 to 560 px, light and dark |
| 4: page jobs could hand over a findings intent | `intentId` and `pendingIntentId` are gone from the page's side of the contract. The panel keeps them |
| 5: Ogham space and Chinese indent | The Ogham space is an ordinary sign now. Up to two U+3000 stay at the start of a line |
| 6: what `stay-inside.mjs` covers | Tried: Vite took a script, and Tailwind a style, from a `node_modules` above the build folder into a package. Such a folder now stops the command. `release/README.md` names this, what is still open, and that deleting `.output` removes the lock |

## 2. Checks actually run
### CI
CI ran for the first time on 2026-12-29, on pull request 1.

| Run | Commit | Result | Cause and repair |
|---|---|---|---|
| 52523139714 | d5db017 | 7 of 8 jobs passed, `visual` failed | The privacy page and the card in the page use the font of the system, which is another one on the runner. Repeated here with other fonts: the same three tests failed, `26 passed`, `3 failed`. The tests draw both with Inter now (8772c44), and the tolerance is unchanged. The pictures no longer find a wrong font family there; `card-frame.spec.ts` does for the card, nothing does for the privacy page |
| 52526363636 | 462ce7a | 7 of 8 jobs passed, `quality` failed | The first lint test with type information loads the whole TypeScript program and took more than its 30 s. The limit for that group is 90 s now (51b2bb6) |
| 52528715185 | 9eefbd7 | **all 8 jobs passed** | |

`nightly.yml` has not run on GitHub. The commit of `actions/upload-artifact` was compared with its tag v7.0.2 on GitHub: they are the same.

### Run on the final code, 462ce7a
**State that was checked.** Three fresh `git clone`s at 462ce7a on 2026-12-29, each installed with `pnpm install --frozen-lockfile --offline`, with Chrome 116 and gitleaks copied from the project folder. The three clones ran at the same time; performance and Lighthouse ran afterwards, alone. No test was repeated and none was red.

| Check | Command | Result | Output |
|---|---|---|---|
| Format, lint, types, tokens | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm tokens:check` | pass | exit 0 each |
| Unit with coverage | `pnpm test:coverage --maxWorkers=10` | pass | `Test Files 170 passed (170)`, `Tests 5417 passed \| 11 skipped (5428)`. Lines 95.74 %, branches 92.31 %, functions 95.84 %, statements 94.79 % |
| Sizes, manifest | `pnpm size`, `pnpm check:manifest` | pass | exit 0 each |
| Dependencies, secrets | `pnpm audit:deps`, `pnpm secrets:scan` | pass | `No known vulnerabilities found`; `no leaks found`, twice |
| Browser, Chromium and production build | `pnpm test:e2e` | pass | `376 passed (2.6m)`, `7 skipped` |
| Browser, Chrome 116 | `pnpm test:e2e:116` | pass | `342 passed (3.3m)`, `2 skipped` |
| First release | `pnpm test:e2e:first-release` | pass | `121 passed (47.3s)`, `3 skipped` |
| Pictures | `pnpm test:visual` | pass | `29 passed (12.0s)` |
| Performance | `pnpm test:perf` | pass | `6 passed (1.3m)` |
| Lighthouse | `pnpm test:lighthouse` | pass | performance 100 and accessibility 100 on three pages |
| Nightly | `pnpm test:e2e:nightly` | pass | `4 passed (4.4m)` |

- **Red run on 5ff0990,** Chrome 116: `1 failed`, `339 passed`. In `in-page-safety.spec.ts:56`, "dialog", the open dialog covered Luddy's button for 23 s, so the test could not click it. QA found a fault of the test, which is fixed. All other suites were green.
- **The red test of the first Chromium run on ab848b9,** `edits.spec.ts:19`, "an edit is stored if the page closes right after it": the recording holds `net::ERR_NETWORK_CHANGED`. The request for the drafts was cut off, so the test ended before it typed anything; no edit was lost. Repeated 60 times with its build: `120 passed`.
- **The red tests of the runs on a88b523 and e6a84b6.** On a88b523 Chromium was red first and green second; Chrome 116 was green first and red in a second run that was not needed. Another project ran its own browser tests and containers on this computer at the same time; the load was up to 89 on 32 cores.
  - a88b523, Chromium, `drafting.spec.ts:63`: the recording holds `net::ERR_NETWORK_CHANGED`. The system log has 28 new network interfaces of containers during that run. This is the known low defect in section 6.
  - a88b523, Chrome 116, `in-page-safety.spec.ts:56`, "named-box": `page.goto: Page crashed`. The cause is **not known**. The system log shows no crash or lack of memory. Repeated 40 times: `40 passed`.
  - e6a84b6, Chrome 116, `slice.spec.ts:240`, "OB4 at the end": 30 s passed while it waited for a button. A change of the network is likely, because containers started in the same minute, but the recording was overwritten. Repeated 40 times: `40 passed`.
  - e6a84b6, unit with coverage: a test with 3,000 made-up drafts passed its 5 s. Alone it takes 1.3 s, on b0e22cb as well. The tests of this kind may take 20 s since a88b523; no check in them was changed.
- **Red run on 6ca8931:** `20 failed` on Chromium, `20 failed` on Chrome 116 and `1 failed` for the first release. Two causes, both in the support code of the tests: code that is bundled for the browser lacked the constants of a build (`__LUDDY_MODE__ is not defined`, 12 of the 20 and the one of the first release), and the setup knew only one version of the consent text, while each kind of build has its own since that commit. b0e22cb changes test code only.
- **An earlier complete run on 529012f** was green.
- **An earlier run on db0c9da:** the suite on Chrome 116 ended with exit 1 after 44 s, because the browser was missing in that clone. It was a fault of the run, not of the code.

### Runs of the fixes after 9519e6f
**State that was checked.** A `git clone` at 9519e6f with these changes, installed with `pnpm install --frozen-lockfile --offline`. Chrome 116 was copied from the project folder. 10 Vitest and 4 Playwright workers.

- `docs/security/asvs-l2.md`
- `src/features/drafting/application/findings-input.test.ts`
- `src/features/drafting/domain/answers.ts`
- `src/features/drafting/domain/withheld-links.ts`
- `src/features/drafting/domain/withheld-links.test.ts` (new)
- `src/features/research/application/findings-intent.test.ts`
- `src/shared/storage/session-store.ts` and its test

| Check | Command | Result | Output |
|---|---|---|---|
| Format, lint, types | `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | pass | exit 0 each |
| Unit with coverage | `pnpm test:coverage --maxWorkers=10` | pass | `Test Files 168 passed (168)`, `Tests 5156 passed \| 11 skipped (5167)`. Lines 95.71 %, branches 92.22 %, functions 95.83 %, statements 94.74 % |
| Unit | `pnpm test --maxWorkers=10` | pass | the same counts |
| Build, full version | `pnpm build:all` | pass | exit 0, for the test build and the production build |
| `findings`, `drafting` and `edits`, Chromium 160 and Chrome 116 | `playwright test --project=chromium --project=chrome-116 --workers=4 --grep-invert "@nightly\|@perf\|@visual"` | pass | `44 passed (1.1m)`, `2 skipped` (typing that an old Chrome loses, section 6) |
| Pictures of the same specs, Chromium | `playwright test --project=chromium --workers=4 --grep @visual` | pass | `3 passed (15.7s)`, pictures unchanged |

- **One red run before that:** the same specs without `--grep-invert`: `3 failed`, `2 skipped`, `47 passed (58.9s)`. The three are picture tests on Chrome 116, for which no pictures exist; the project's own command leaves them out. It was a mistake in the command.
- The complete suites were not run on this state, but later on 462ce7a, see above.

### Runs of the conductor on 9519e6f
Reported by the conductor, before the fixes above.

| Check | Result |
|---|---|
| Unit | `5110 passed`, `11 skipped` |
| Complete browser suite, first run | **`1 failed`**, `713 passed`. The failed test ran out of time while its browser was set up |
| Complete browser suite, second run, recordings kept in memory | `714 passed`, `0 failed`, `9 skipped` |
| First release | `119 passed`, `3 skipped` |
| Visual | `29 passed` |

### Time of the unit suite
Constitution §3 sets a limit of 60 s for the unit and contract suite. **It is met on a computer that is not overloaded:** 33 s on 529012f, 27 s on a88b523 and 31 s on the code of ab848b9. The older runs below, and the ones with coverage beside other clones (52 to 80 s), did not meet it. On the CI runner the suite with coverage took 154 s (run 52526363636), so **the limit is not met there**; without coverage it has not been measured on CI.

| Run | Time | Load of 32 cores |
|---|---|---|
| 529012f, without coverage | 33 s | 12 at the start |
| Conductor, 9519e6f | 137 s | high, no number given |
| Fixes, with coverage | 144 s | 94 at the start, 59 at the end |
| Fixes, without coverage | 96 s | 89 at the end |

### Run of T-087 on 53931b7
**State that was checked.** A fresh `git clone` at 53931b711a4f57a03f62198fc2827d33584bff275b929fd5845439cb02a13dcf with the uncommitted changes of T-087 applied, installed with `pnpm install --frozen-lockfile --offline` (exit 0). The changed files:

- `package.json`
- `release/README.md`
- `scripts/ci-workflow.test.ts`
- `scripts/package-release.mjs`
- `scripts/package-release.test.ts`
- `src/features/drafting/application/draft-jobs.ts`
- `src/features/drafting/application/findings-input.test.ts`
- `src/features/drafting/application/findings-input.ts`
- `src/features/drafting/domain/answers.ts`
- `src/features/drafting/domain/findings.ts`
- `src/features/drafting/domain/prompt.ts`
- `src/features/drafting/ui/draft-parts.tsx`
- `src/features/drafting/ui/draft-tab.test.tsx`
- `src/features/drafting/ui/kept-drafts.tsx`
- `src/features/drafting/ui/use-draft-set.ts`
- `src/features/in-page/application/view-state.ts`
- `src/features/in-page/worker.ts`
- `src/shared/i18n/en/findings.ts`
- `src/shared/lib/visible-text.test.ts`
- `src/shared/lib/visible-text.ts`
- `src/shared/messaging/contracts.test.ts`
- `src/shared/messaging/contracts.ts`
- `tests/e2e/findings.spec.ts`
- `tests/e2e/security-core.spec.ts`
- `tests/setup/card.tsx`
- `tests/wiring/drafting.test.ts`
- `tests/wiring/research.test.ts`
- `src/features/drafting/domain/withheld-links.ts` (new)

Written after the run and so not part of it: this report, `implementation-history.md` and the status of T-087 in `specs/tasks.md`.

Two things do not come with an offline installation and were copied from the project folder: Chrome for Testing 116.0.5845.96 and gitleaks 8.30.1, both checked by checksum when they were first installed.

**Machine.** Shared, 32 cores, load 40 to 150 from other work. Limits: 10 Vitest workers, 8 Playwright workers, given as options. `pnpm verify` was run as its single parts, in its order. No two browser suites ran at once. No limit was raised, no test skipped, no retry added.

| Check | Command | Result | Output |
|---|---|---|---|
| Format | `pnpm format:check` | pass | exit 0 |
| Lint | `pnpm lint` | pass | exit 0 |
| Typecheck | `pnpm typecheck` | pass | exit 0 |
| Tokens and contrast | `pnpm tokens:check` | pass | `Contrast: 194 pairs pass WCAG 2.2 AA.` |
| Unit + integration | `pnpm test --maxWorkers=10` | pass | `Test Files 167 passed (167)`, `Tests 5110 passed \| 11 skipped (5121)`. The 11 are cases of the shared contract suite that do not apply to a provider, for example "gets no key" |
| Coverage | `pnpm test:coverage --maxWorkers=10` | pass | Lines 95.69 %, branches 92.22 %, functions 95.82 %, statements 94.72 % (limit 80 %, and 100 % for the listed files). Coverage of changed lines alone is not measured |
| Build and sizes | `pnpm size` | pass | gzipped: trigger 20.66 of 25 kB, card 119.8 of 150, worker 84.89 of 120, side panel JS 165.07 of 300, app page JS 195.31 of 300, CSS 8.01 of 50 each |
| Manifest | `pnpm check:manifest` | pass | `Manifest: both builds match the snapshot. 9 packaged files scanned.` |
| Dependency audit | `pnpm audit:deps` | pass | `No known vulnerabilities found` (0 critical, 0 high) |
| Secret scan | `pnpm secrets:scan` | pass | `24 commits scanned`, `no leaks found`, for the history and for the files |
| E2E, Chromium 160 and production build | `pnpm test:e2e --workers=8` | pass | `374 passed (4.1m)`, `7 skipped` (tests of the mock hosts, which the production build does not have) |
| E2E, Chrome 116 | `pnpm test:e2e:116 --workers=8` | pass | `340 passed (2.9m)`, `2 skipped` (typing that an old Chrome loses, section 6) |
| Accessibility (axe) | part of both runs above, tag `@a11y` | pass | 110 tests in each browser, 0 serious or critical |
| Visual regression | `pnpm test:visual --workers=8` | pass | `29 passed (18.9s)` |
| Nightly | `pnpm test:e2e:nightly --workers=8` | pass | `4 passed (4.4m)` |
| **E2E of the first release** | `pnpm test:e2e:first-release --workers=8` | **fail**, passed in the conductor's later run | **`1 failed`**, `3 skipped` (no part in the page), `118 passed (1.9m)`. See below |
| Performance, alone | `pnpm test:perf` (one worker) | pass | `6 passed (1.5m)`, load 87 to 124. Numbers below |
| Lighthouse, alone | `pnpm test:lighthouse` | pass | App page (first start and with data) and side panel page: performance 100 of 90, accessibility 100 of 95 each. Load 111 to 115 |
| CI (`ci.yml`) | — | pass on 9eefbd7 | See "CI" above. `nightly.yml`: **not run** on GitHub |

Every Playwright command also had `--output=<folder>`, to keep the recordings. In each browser three tests of `smoke.spec.ts` are marked with a cross in the output: they must fail, to prove that the harness reports a fault, and Playwright counts them as passed.

**The red test.** `side-panel.spec.ts:100` reached its limit of 30 s, because starting the browser took 26.1 s of them. It passed in the conductor's later run of the same suite on 9519e6f. The details are at the end of the history.

**Outside interference.** One case, no test failed by it: in `pnpm test:e2e` the opening of the made-up feed (`?fixture=open-boxes`) was reported as `net::ERR_NETWORK_CHANGED` and tried a second time by the harness.

**Performance.**

| Budget | Measured | Limit |
|---|---|---|
| Trigger, longest task on the feed (NR-001) | 35.4 ms; Luddy's own longest 14.2 ms | 50 ms |
| Trigger, added CLS | 0 | 0.01 |
| Card frame after a click, p95 of 10 | 21 ms | 200 ms |
| Loading state, p95 of 20 | 34.7 ms | 200 ms |
| Own overhead of a request, p95 of 50 (NR-003) | 94.1 ms | 300 ms |
| App page: FCP, LCP, CLS, TBT, INP | 132 ms, 216 ms, 0.012, 0 ms, 88 ms | 1.5 s, 2.5 s, 0.1, 200 ms, 200 ms |
| Side panel page: the same | 220 ms, 356 ms, 0, 0 ms, 80 ms | the same |

**The trigger budget was missed in earlier runs** (up to 59.2 ms, 3 of 7 runs in T-074) and is met in this one run. One run does not settle it. The trigger is not in the first release.

## 3. Acceptance criteria status
Each test named here ran in section 2. Many criteria have their ID in the title of a test. These have none, and were matched by what the test does: AC-003b, 004b, 005a, 005d, 009c, 011a, 012c, 013a to c, 014a, 014c, 015c, 016a to c, 017a, 017b, 018c, 018d, 019a to d, 020a to c, 021a to c, 023a, 023c, 029d, 031a, 031c, 032b, 033b, 033d, 034a to d, 035d.

| Requirement | Criteria met? | Evidence |
|---|---|---|
| R-001 One control per post or box | yes, on made-up pages; not in the first release | AC-001a to c: `trigger.spec.ts`, `find-posts.test.ts`, `placement.test.ts`, `card-frame.spec.ts`. LinkedIn's real markup (C1) was never seen |
| R-002 Read only after activation | yes, on made-up pages; not in the first release | AC-002a, b: `trigger.spec.ts`, `read-post.test.ts`, `tests/wiring/drafting.test.ts`. AC-002c: `page.production.spec.ts` |
| R-003 Visible text only | yes, on made-up pages; not in the first release | AC-003a: `card-insert.spec.ts`, `insert.spec.ts`. AC-003b: `card.test.tsx`, `in-page.spec.ts` (their titles say AC-004a). AC-003c: `read-post.test.ts` |
| R-004 Three distinct drafts | yes, against the mock | AC-004a: `in-page.spec.ts`, `slice.spec.ts` in the panel. AC-004b: `drafts.test.ts`, `draft-jobs.test.ts`. How good real drafts are is not known |
| R-005 Grounded drafts, visible gaps | yes, against the mock | AC-005a: `drafts.test.ts`. AC-005b, c: `draft-tab-actions.test.tsx`, `card-insert.spec.ts`. AC-005d: `text.test.ts`, `findings-input.test.ts`. Whether a real model keeps to the rules is not known |
| R-006 Edit, regenerate, shorten, tone | yes, against the mock | AC-006a to d: `draft-tab-actions.test.tsx`, `drafting.spec.ts`, `edits.spec.ts` |
| R-007 Insert only on request | yes, on made-up pages; not in the first release | AC-007a to c: `card-insert.spec.ts`, `insert.spec.ts`. LinkedIn's real editor was never tried |
| R-008 Never operate LinkedIn's controls | yes, on made-up pages; not in the first release | AC-008a: `in-page.spec.ts`. AC-008b: `insert.spec.ts`. AC-008c: `rules.test.ts`. The first release puts no script in the page at all: `build-parts.spec.ts` |
| R-009 Copy is always there | yes | AC-009a, b: `card-insert.spec.ts`, `insert.spec.ts`; in the panel `slice.spec.ts`. AC-009c: `draft-tab.test.tsx` |
| R-010 Reply to the right comment | partly | AC-010a, b: `card-reply.spec.ts`, AC-010c: `card-insert.test.tsx` (page only, not in the first release). AC-010d, the reply in the panel: `draft-tab-states.test.tsx`, `drafting.spec.ts` |
| R-011 Summary, claims, opinions | yes, against the mock | AC-011a: `answers.test.ts`, `research.spec.ts`. AC-011b, c: `research-jobs.test.ts` |
| R-012 Four statuses with sources | yes, against the mock | AC-012a, b: `search-job.test.ts`, `verdict.test.ts`. AC-012c: `evidence.test.ts`, `research.test.tsx`. Whether real verdicts are right is not known |
| R-013 Sources beside the claim | yes, against the mock | AC-013a, b: `research-tab.test.tsx`, `research.spec.ts`. AC-013c: `evidence.test.ts` |
| R-014 Search after a notice | yes, against the mock | AC-014a: `research-run.test.tsx`, `research.spec.ts`. AC-014b: `research-jobs.test.ts`. AC-014c: `destination.test.ts`, `research.spec.ts`. AC-014d: `search-job.test.ts`, `nightly.spec.ts`. AC-014e: `search-job.test.ts`. AC-014f: `check-claim.test.ts` |
| R-015 No verdict without a source | yes, against the mock | AC-015a, b: `research-jobs.test.ts`, `verdict.test.ts`. AC-015c: `research.spec.ts`, `build-parts.spec.ts` |
| R-016 Disclosure and consent | yes | AC-016a, b: `disclosure-step.test.tsx`, `onboarding.spec.ts`, `slice.spec.ts`. AC-016c: `disclosure-step.test.tsx`. AC-016d: `privacy-data.spec.ts`. Each build shows the text that is true for it, with a version of its own: `disclosure.test.tsx`. The owner has approved the words (section 5) |
| R-017 Choose where Luddy appears | partly | AC-017a: `mode-step.test.tsx`. AC-017b: `build-parts.spec.ts`, `trigger-registration.test.ts`. AC-017c: `trigger.spec.ts`, AC-017d: `card-panel.spec.ts` (page only). **Chrome's own permission prompt: not run** |
| R-018 Side-panel-only mode | yes, against the mock | AC-018a: `draft-tab-states.test.tsx`. AC-018b: `side-panel.spec.ts`. AC-018c: `draft-tab.test.tsx`. AC-018d: `selection.test.ts`. The click in the native menu is run by a person with the probe |
| R-019 Five provider types | yes, against the mock; **no real provider was called** | AC-019a: `tests/contract/openai.test.ts`, `anthropic.test.ts`, `gemini.test.ts`, `ollama.test.ts`, `compatible.test.ts`. AC-019b: `connect-provider.test.tsx`, `onboarding.spec.ts`. AC-019c: `addresses.test.ts`, `connect-own.test.tsx`. AC-019d: `ai-services.spec.ts`. Gemini is not in the first release |
| R-020 Always show the destination | yes, against the mock | AC-020a to c: `destination.test.ts`, `providers.spec.ts`. AC-020d: `card-changes.spec.ts`, `side-panel.spec.ts` |
| R-021 Exact help for Ollama | yes, against the mock; **no real Ollama was run** | AC-021a, b: `connect-own.test.tsx`, `tests/contract/ollama.test.ts`, `ai-services.spec.ts`. AC-021c: `connect-own.test.tsx` |
| R-022 Your voice | yes, against the mock | AC-022a, b: `draft-jobs.test.ts`. AC-022c, d: `voice-settings.test.tsx`, `voice.spec.ts` |
| R-023 Request states, cancel, no retry | yes, against the mock | AC-023a: `slice.spec.ts`, `research.spec.ts`. AC-023b, d: `side-panel.spec.ts`. AC-023c: `jobs.test.ts`, `nightly.spec.ts` |
| R-024 Unknown and messaging pages | partly | AC-024a: `card-panel.spec.ts`, `trigger.spec.ts`. AC-024b: `card-changes.spec.ts`. AC-024c: `draft-tab-states.test.tsx`. AC-024d: `find-posts.test.ts`. Without in-page mode the panel does not know the page beside it. A selection from the floating message window is accepted (section 6) |
| R-025 See and delete everything | yes | AC-025a, b, e: `privacy-data.spec.ts`. AC-025c, d: `delete-item.test.ts`, `data-settings.test.tsx`, `delete-everything.test.ts` |
| R-026 Usage summary | yes | AC-026a to c: `usage-summary.test.tsx`, `summary.spec.ts` |
| R-027 Draft from findings | partly: in the panel, not in the card | AC-027a, b, d: `findings-picker.test.tsx`, `findings.spec.ts`. AC-027c: `findings-intent.test.ts`, `findings-input.test.ts`, `tests/wiring/research.test.ts`. The specification wants the card if the post is still there |
| R-028 Drafting next to the comment box | yes, on made-up pages; **not in the first release** | AC-028a: `in-page.spec.ts`. AC-028b: `card-frame.spec.ts`. AC-028c: `card-changes.spec.ts`. AC-028d: `card-insert.spec.ts` |
| R-029 Search source settings | yes, against the mock | AC-029a to c: `search-settings.spec.ts`, `search-settings.test.tsx`. AC-029d: `search-settings.test.tsx`, "keeps the own search of … within reach, with the reason why it cannot be chosen". Tavily was never called and is not in the first release |
| R-030 Builds with and without parts | yes | AC-030a to d: `build-parts.spec.ts`. AC-030e: `search-services.test.ts`. The consent text of each build: `disclosure.test.tsx` |
| R-031 Text that is too long | yes, against the mock | AC-031a: `draft-tab-states.test.tsx`. AC-031b, d: the same and `fit-source.test.ts`. AC-031c: `draft-tab-states.test.tsx`, `draft-jobs.test.ts`. AC-031e: `card-changes.spec.ts`. What a real Ollama does was not run |
| R-032 Open screens follow changes | partly | AC-032a, c, d: `card-changes.spec.ts` (card). AC-032b: `card-changes.spec.ts`, `panel.test.tsx`. In the panel: `side-panel.spec.ts` |
| R-033 Work is kept for the session | yes | AC-033a: `draft-tab-states.test.tsx`. AC-033b: `panel.test.tsx`. AC-033c: `session-store.test.ts`. AC-033d: `markers.spec.ts` |
| R-034 Ways in, missing setup | yes | AC-034a: `background.test.ts`, `slice.spec.ts`. AC-034b: `panel.test.tsx`, `slice.spec.ts`. AC-034c, d: `panel.test.tsx` |
| R-035 Release check fails closed | yes | AC-035a to c, e: `check-release.test.ts`, `package-release.test.ts`. AC-035d: `build-settings.test.ts`, `check-manifest.test.ts`. No package was made for the project: the owner has approved nothing |
| NR-001 Page impact | yes in this run; **missed in earlier runs**. Not in the first release | `pnpm size`; `performance.spec.ts`. In-page only |
| NR-002 Interface speed | yes | `performance.spec.ts`, `pnpm size`, `pnpm test:lighthouse` |
| NR-003 Own overhead and limits | yes, against the mock | `performance.spec.ts`, contract suite, `nightly.spec.ts` |
| NR-004 WCAG 2.2 AA | partly | axe and keyboard: `accessibility.spec.ts`, `keyboard.spec.ts` and the `@a11y` test of each screen; contrast: `pnpm tokens:check`. **Screen readers: not run.** Forced colours: not confirmed |
| NR-005 ASVS Level 2 | partly | A check by chapter by the author of the code: `docs/security/asvs-l2.md`, held together by `tests/security/evidence.test.ts`. The independent check is QA's |
| NR-006 Keys and voice protected | yes | `markers.spec.ts`, `summary.spec.ts`, `forms.test.tsx` |
| NR-007 Untrusted content | yes for the code; not shown for real models | `pnpm test:injection`: `drafting.test.tsx`, `research.test.tsx` |
| NR-008 Network limits | yes | `guarded-fetch.test.ts`, `address-rules.test.ts`, `security-core.spec.ts` |
| NR-009 Privacy | yes, on made-up pages | `read-post.test.ts`, `markers.spec.ts`, `hostile-page.spec.ts` |
| NR-010 Store rules | partly | `pnpm check:manifest`, `release-documents.test.ts`. Privacy policy and store text are drafts. **Store review: not run** |
| NR-011 Works without the provider | yes | `side-panel.spec.ts` (offline and each error) |
| NR-012 Replaceable page logic | yes, on made-up pages | `rules.test.ts`, `find-posts.test.ts`, `composer.test.ts` |
| NR-013 Offline tests | yes | `pnpm test:coverage`, `network-guard.test.ts`, `smoke.spec.ts`, secret scan |
| NR-014 Chrome 116 and later | yes for Chrome 116 and Chromium 160 | `pnpm test:e2e` and `pnpm test:e2e:116`. **Branded Chrome and Edge: not run** |
| NR-015 Languages | yes | `rules.test.ts`, `en.test.ts`, `insert.spec.ts`, `visible-text.test.ts`. Mixed directions: see section 6 |
| NR-016 Evaluation kit | the kit: yes. **The evaluations: not run** | `tests/evaluation/evaluation.test.ts` |
| NR-101 Sender check | yes | `gate.test.ts`, `types.test.ts` |
| NR-102 No key or voice in messages | yes | `contracts.test.ts`, `markers.spec.ts` |
| NR-103 Strict schemas, page job limit | yes | `contracts.test.ts`, `gate.test.ts`, `session-store.test.ts` |
| NR-104 Closed root, trusted events | **no, not as intended**; does not touch the first release | The measure holds in `page.production.spec.ts` and `in-page-safety.spec.ts`: the root is closed and made-up clicks do nothing. But `window.find()` tells a page what stands in the card (H1) |
| NR-105 No LinkedIn control activated | yes, on made-up pages; not in the first release | `rules.test.ts`; the spies run after every browser test |
| NR-106 No reading before activation | yes, on made-up pages; not in the first release | `trigger.spec.ts`, `find-posts.test.ts` |
| NR-107 Consent and notice in the worker | yes | `gate.test.ts`, `security-core.spec.ts`. The owner has decided which LinkedIn paths are private; `/mynetwork` and `custom-invite` were confirmed on 2026-12-29 (section 6) |
| NR-108 Manifest snapshot | yes | `pnpm check:manifest`, `check-manifest.test.ts` |
| NR-109 Only the shown destination | yes | `guarded-fetch.test.ts`, `jobs.test.ts`, `side-panel.spec.ts` |
| NR-110 Least data per call | yes | `pnpm test:contract`: `native-search.test.ts`, `openai.test.ts`; `findings-input.test.ts` |
| NR-111 Output validated and cleaned | yes | `text.test.ts`, `visible-text.test.ts`, `pnpm test:injection` |
| NR-112 Sources only from the search | yes | `evidence.test.ts`, `research.test.tsx` |
| NR-113 Verdict rule | yes | `verdict.test.ts`; `verdict.ts` is on the 100 % list of the coverage check |
| NR-114 No remote resources | yes | `research.spec.ts` ("nothing is sent while results are shown") |
| NR-115 CSP and no HTML sinks | yes | `check-manifest.test.ts`, `rules.test.ts`, `bundle.production.spec.ts` |
| NR-116 Endpoint rules and key origin | yes | `addresses.test.ts`, `address-rules.test.ts`, `vault.test.ts` |
| NR-117 Encryption at rest | yes | `vault.test.ts`, `markers.spec.ts` |
| NR-118 Complete deletion | yes | `delete-everything.test.ts`, `privacy-data.spec.ts` |
| NR-119 Allow-listed log fields | yes | `usage-rules.test.ts`, `summary.test.ts`, `markers.spec.ts` |
| NR-120 `store: false` | yes, against the mock | `openai.test.ts`, `gemini.test.ts` |
| NR-121 Time, size, cancel, no repeat | yes, against the mock | `streams.test.ts`, the contract suite |
| NR-122 Ollama origin advice | yes | `connect-own.test.tsx`, `check-manifest.test.ts` |
| NR-123 Supply chain | partly | `pnpm secrets:scan`, `pnpm audit:deps`, `ci-workflow.test.ts`. CI: `security` passed on 9eefbd7 |
| NR-124 Release check | yes | As R-035 |
| NR-125 Names become roles | yes, on made-up pages; not in the first release | `read-post.test.ts`, `card-insert.spec.ts` |
| NR-126 State only in IndexedDB | yes | `rules.test.ts`, `security-core.spec.ts` on both browsers |
| NR-127 Honest "on this device" | yes, against the mock | `destination.test.ts`, `ollama-model-facts.test.ts`, `ollama.test.ts` |
| NR-128 Text budget | yes, against the mock | `text-budget.test.ts`, `fit-source.test.ts`, `ollama.test.ts` |
| NR-129 Findings intent | yes | `findings-intent.test.ts`, `findings-input.test.ts`, `tests/wiring/research.test.ts`; LinkedIn's page cannot hand one over: `contracts.test.ts` |

<details><summary>Where these test files are</summary>

- `accessibility.spec.ts`: `tests/e2e/accessibility.spec.ts`
- `address-rules.test.ts`: `src/shared/net/address-rules.test.ts`
- `addresses.test.ts`: `src/features/providers/domain/addresses.test.ts`
- `ai-services.spec.ts`: `tests/e2e/ai-services.spec.ts`
- `answers.test.ts`: `src/features/research/domain/answers.test.ts`
- `anthropic.test.ts`: `tests/contract/anthropic.test.ts`
- `background.test.ts`: `tests/wiring/background.test.ts`
- `build-parts.spec.ts`: `tests/e2e/build-parts.spec.ts`
- `build-settings.test.ts`: `src/shared/config/build-settings.test.ts`
- `bundle.production.spec.ts`: `tests/e2e/bundle.production.spec.ts`
- `card-changes.spec.ts`: `tests/e2e/card-changes.spec.ts`
- `card-frame.spec.ts`: `tests/e2e/card-frame.spec.ts`
- `card-insert.spec.ts`: `tests/e2e/card-insert.spec.ts`
- `card-insert.test.tsx`: `src/features/in-page/ui/card/card-insert.test.tsx`
- `card-panel.spec.ts`: `tests/e2e/card-panel.spec.ts`
- `card-reply.spec.ts`: `tests/e2e/card-reply.spec.ts`
- `card.test.tsx`: `src/features/in-page/ui/card/card.test.tsx`
- `check-claim.test.ts`: `src/features/research/application/check-claim.test.ts`
- `check-manifest.test.ts`: `scripts/check-manifest.test.ts`
- `check-release.test.ts`: `scripts/check-release.test.ts`
- `ci-workflow.test.ts`: `scripts/ci-workflow.test.ts`
- `compatible.test.ts`: `tests/contract/compatible.test.ts`
- `composer.test.ts`: `src/features/in-page/infrastructure/linkedin/composer.test.ts`
- `connect-own.test.tsx`: `src/features/providers/ui/connect-own.test.tsx`
- `connect-provider.test.tsx`: `src/features/providers/ui/connect-provider.test.tsx`
- `contracts.test.ts`: `src/shared/messaging/contracts.test.ts`
- `data-settings.test.tsx`: `src/features/privacy-data/ui/data-settings.test.tsx`
- `delete-everything.test.ts`: `src/features/privacy-data/application/delete-everything.test.ts`, `tests/wiring/delete-everything.test.ts`
- `delete-item.test.ts`: `src/features/privacy-data/application/delete-item.test.ts`
- `destination.test.ts`: `src/features/providers/domain/destination.test.ts`
- `disclosure-step.test.tsx`: `src/features/consent/ui/disclosure-step.test.tsx`
- `draft-jobs.test.ts`: `src/features/drafting/application/draft-jobs.test.ts`
- `draft-tab-actions.test.tsx`: `src/features/drafting/ui/draft-tab-actions.test.tsx`
- `draft-tab-states.test.tsx`: `src/features/drafting/ui/draft-tab-states.test.tsx`
- `draft-tab.test.tsx`: `src/features/drafting/ui/draft-tab.test.tsx`
- `drafting.spec.ts`: `tests/e2e/drafting.spec.ts`
- `drafting.test.tsx`: `tests/injection/drafting.test.tsx`
- `drafts.test.ts`: `src/features/drafting/domain/drafts.test.ts`
- `edits.spec.ts`: `tests/e2e/edits.spec.ts`
- `en.test.ts`: `src/shared/i18n/en.test.ts`
- `evidence.test.ts`: `src/features/research/domain/evidence.test.ts`, `tests/security/evidence.test.ts`
- `find-posts.test.ts`: `src/features/in-page/infrastructure/linkedin/find-posts.test.ts`
- `findings-input.test.ts`: `src/features/drafting/application/findings-input.test.ts`
- `findings-intent.test.ts`: `src/features/research/application/findings-intent.test.ts`
- `findings-picker.test.tsx`: `src/features/research/ui/findings-picker.test.tsx`
- `findings.spec.ts`: `tests/e2e/findings.spec.ts`
- `fit-source.test.ts`: `src/features/drafting/domain/fit-source.test.ts`
- `forms.test.tsx`: `src/shared/ui/forms.test.tsx`
- `gate.test.ts`: `src/shared/messaging/gate.test.ts`
- `gemini.test.ts`: `tests/contract/gemini.test.ts`
- `guarded-fetch.test.ts`: `src/shared/net/guarded-fetch.test.ts`
- `hostile-page.spec.ts`: `tests/e2e/hostile-page.spec.ts`
- `in-page-safety.spec.ts`: `tests/e2e/in-page-safety.spec.ts`
- `in-page.spec.ts`: `tests/e2e/in-page.spec.ts`
- `insert.spec.ts`: `tests/e2e/insert.spec.ts`
- `jobs.test.ts`: `src/shared/messaging/jobs.test.ts`
- `keyboard.spec.ts`: `tests/e2e/keyboard.spec.ts`
- `markers.spec.ts`: `tests/e2e/markers.spec.ts`
- `mode-step.test.tsx`: `src/features/mode/ui/mode-step.test.tsx`
- `native-search.test.ts`: `src/features/research/infrastructure/native-search.test.ts`, `tests/contract/native-search.test.ts`
- `network-guard.test.ts`: `tests/setup/network-guard.test.ts`
- `nightly.spec.ts`: `tests/e2e/nightly.spec.ts`
- `ollama-model-facts.test.ts`: `src/features/providers/infrastructure/ollama-model-facts.test.ts`
- `ollama.test.ts`: `tests/contract/ollama.test.ts`
- `onboarding.spec.ts`: `tests/e2e/onboarding.spec.ts`
- `openai.test.ts`: `tests/contract/openai.test.ts`
- `package-release.test.ts`: `scripts/package-release.test.ts`
- `page.production.spec.ts`: `tests/e2e/page.production.spec.ts`
- `panel.test.tsx`: `src/entrypoints/sidepanel/panel.test.tsx`
- `performance.spec.ts`: `tests/e2e/performance.spec.ts`
- `placement.test.ts`: `src/features/in-page/ui/trigger/placement.test.ts`
- `privacy-data.spec.ts`: `tests/e2e/privacy-data.spec.ts`
- `providers.spec.ts`: `tests/e2e/providers.spec.ts`
- `read-post.test.ts`: `src/features/in-page/infrastructure/linkedin/read-post.test.ts`
- `release-documents.test.ts`: `tests/wiring/release-documents.test.ts`
- `research-jobs.test.ts`: `src/features/research/application/research-jobs.test.ts`
- `research-run.test.tsx`: `src/features/research/ui/research-run.test.tsx`
- `research-tab.test.tsx`: `src/features/research/ui/research-tab.test.tsx`
- `research.spec.ts`: `tests/e2e/research.spec.ts`
- `research.test.tsx`: `tests/injection/research.test.tsx`
- `rules.test.ts`: `tests/lint/rules.test.ts`
- `search-job.test.ts`: `src/features/research/application/search-job.test.ts`
- `search-services.test.ts`: `tests/contract/search-services.test.ts`
- `search-settings.spec.ts`: `tests/e2e/search-settings.spec.ts`
- `search-settings.test.tsx`: `src/features/research/ui/search-settings.test.tsx`
- `security-core.spec.ts`: `tests/e2e/security-core.spec.ts`
- `selection.test.ts`: `src/features/panel/selection.test.ts`, `src/features/in-page/infrastructure/linkedin/selection.test.ts`
- `session-store.test.ts`: `src/shared/storage/session-store.test.ts`
- `side-panel.spec.ts`: `tests/e2e/side-panel.spec.ts`
- `slice.spec.ts`: `tests/e2e/slice.spec.ts`
- `smoke.spec.ts`: `tests/e2e/smoke.spec.ts`
- `streams.test.ts`: `src/shared/net/streams.test.ts`
- `summary.spec.ts`: `tests/e2e/summary.spec.ts`
- `summary.test.ts`: `src/features/usage/domain/summary.test.ts`
- `text-budget.test.ts`: `src/shared/lib/text-budget.test.ts`
- `text.test.ts`: `src/features/drafting/domain/text.test.ts`, `src/features/research/domain/text.test.ts`
- `trigger-registration.test.ts`: `src/features/in-page/application/trigger-registration.test.ts`
- `trigger.spec.ts`: `tests/e2e/trigger.spec.ts`
- `types.test.ts`: `src/shared/messaging/types.test.ts`
- `usage-rules.test.ts`: `src/features/usage/domain/usage-rules.test.ts`
- `usage-summary.test.tsx`: `src/features/usage/ui/usage-summary.test.tsx`
- `vault.test.ts`: `src/shared/storage/vault.test.ts`
- `verdict.test.ts`: `src/features/research/domain/verdict.test.ts`
- `visible-text.test.ts`: `src/shared/lib/visible-text.test.ts`
- `voice-settings.test.tsx`: `src/features/voice/ui/voice-settings.test.tsx`
- `voice.spec.ts`: `tests/e2e/voice.spec.ts`

</details>

## 4. Design system conformance
- **Hardcoded visual values found: 0.** `src/shared/ui/classes.test.ts` fails on raw colours, sizes and fonts and on any class that makes no CSS. The four assumed LinkedIn colours in `scripts/check-contrast.mjs` serve the calculation only.
- **Contrast:** `194 pairs pass WCAG 2.2 AA`, light and dark.
- **New components or variants:** `DataRow` was added to the design system. No new variant of Button, Badge, Alert or Skeleton. The base is shadcn/ui with the style `radix-nova` and the colour `mauve`, with Inter; in LinkedIn's page the font is that of the system.
- **axe:** 0 serious or critical in 110 `@a11y` tests in Chromium 160 and again in Chrome 116, at widths from 320 px, in light and dark.
- **Visual regression:** `29 passed`, against 234 stored pictures. No picture was made or changed by T-087. The pictures were made by the implementer. **No person has approved them.**
- Not looked at: forced colours, and the panel inside Chrome's own side panel (one test writes drafts there; look, keyboard and axe are checked in a tab).

## 5. Deviations from spec
220 entries: 163 accepted by the conductor, 57 decided by the owner, none open. The texts without a document stand in `docs/reports/texts-for-review.md`. The conductor is the AI that leads the build, not a person. It read each entry and accepted only technical ones: files, tests, tools, contracts and stricter rules. Entries about texts, privacy, safety, cost or scope went to the owner. "Private pages", which refuses more than the owner had named at first, was confirmed by the owner on 2026-12-29. "Owner" means an answer of the project owner in the session on that date. On 2026-12-29 the last 49 were put to the owner as six groups with a recommendation each, and as the list of texts, with two questions: whether the recommendations hold, and whether all texts are approved. The answer to both was "OK", without an exception. None of this approves a release.

| Item | Deviation | Reason | Approved by |
|---|---|---|---|
| T-001 offline rule | The first RED run of the network guard sent one real request to `https://example.com` and tried `http://192.168.0.1`. The network was allowed only for installing packages. Nothing about Luddy was sent | The guard did not exist yet and the samples were reachable addresses. They were replaced at once by reserved ones (`.invalid`, `192.0.2.1`) | owner, 2026-12-29 |
| T-001 files | `tests/setup/` added | The task asks for a Vitest setup that blocks `fetch` but lists no place for it. `dom.ts` removes rendered components after each test | conductor, 2026-12-29 |
| T-003 files | `scripts/token-tree.mjs` and `scripts/token-format.mjs` added | T-004 reads tokens in the same way; one file would have mixed three jobs | conductor, 2026-12-29 |
| T-005 files | `vitest.config.ts` changed | Unit tests need the same compile-time constants as a build | conductor, 2026-12-29 |
| T-006 e2e hosts | The `e2e` build is granted all three optional host patterns | No document names the hosts. Tests cannot click Chrome's prompt for any of them | conductor, 2026-12-29 |
| T-006 snapshot | `version` and `version_name` are compared with `package.json`, not with the snapshot | Otherwise every release would need an ADR | conductor, 2026-12-29 |
| T-007 files | `scripts/ci-workflow.test.ts` and `scripts/install-gitleaks.test.ts` added | Tests for the workflow, the budgets and the checksum | conductor, 2026-12-29 |
| T-007 test | The made-up key was checked by hand, not in `pnpm test` | The scanner is not installed when unit tests run in CI | conductor, 2026-12-29 |
| T-008 contract | Added to architecture §7.1: `tabId` in panel messages and jobs, call counts and `researchId` in results, model list in the test result | The panel is not in a tab; RS-17 and T-037 need the others | conductor, 2026-12-29 |
| T-008 setup page | `page.open-setup` names a provider only through a closed list of routes such as `providers/openai` | T-008 forbids a provider field in page messages, and T-042 needs the page to open one provider | conductor, 2026-12-29 |
| T-009 files | `format.ts` and two test files added | The task asks for `Intl` helpers and tests without naming files | conductor, 2026-12-29 |
| T-010 files | `src/shared/styles/motion.css`, `cn.test.ts`, `classes.test.ts` added; `src/entrypoints/{app,sidepanel}/main.tsx` import the new CSS entry | Skeleton pulse for both surfaces; tests; pages need their style | conductor, 2026-12-29 |
| T-010 shadcn init | `init` does not know WXT and stopped. It was repeated in the copy with a stand-in `vite.config.ts`. It also added the packages `cn`, `shadcn` and Geist there; none was taken over | No pinned version may change | conductor, 2026-12-29 |
| T-002 test | The two type-aware lint tests have a limit of 30 s in place of 5 s | Loading the TypeScript program took 5.6 s under coverage and failed the run | conductor, 2026-12-29 |
| T-003 test | The three `command` tests in `scripts/build-tokens.test.ts` have a limit of 30 s in place of 5 s. One of them writes its starting files itself instead of building them | Every build compiles all Tailwind classes. Under coverage, with a load average of 55 to 71 on 32 cores, two of these tests passed 5 s and failed `pnpm verify` twice | conductor, 2026-12-29 |
| T-011 files | `common.ts` has three new texts: "(optional)", Show, Hide. `tests/gallery/parts.tsx` added | The components need them; two gallery files share the parts | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-011 Select | While the list is open the rest of the page is `inert` | Radix hides it from screen readers but leaves it focusable: a serious axe finding | conductor, 2026-12-29 |
| T-014 spike | No fallback needed. The worker's `fetch` accepts the self-signed certificate in Chromium 160 and in Chrome 116. Names, IP addresses and other local ports that are not listed fail in both | Spike result | conductor, 2026-12-29 |
| T-014 limits | The `e2e` build uses the real limits. A test can only shorten them, through a global that `time-limits.ts` reads. The branch is not in a production bundle: checked with a test bundle and in the built files | Gate finding 3. Plan §6 says "shortened limits in the `e2e` build". Worker code must read time limits with `timeLimit()` | conductor, 2026-12-29 |
| T-014 checksum | The SHA-256 of Chrome 116 was computed here, not published by Google | Google states only size, MD5 and CRC32C for the archive. Size and MD5 matched. Only Linux x64 is pinned | conductor, 2026-12-29 |
| T-014 browser folder | Chrome 116 is in `node_modules/.cache/luddy/`, not in `.tools/`. The scanner's default rules skip that folder | The secret scan read Chrome's own files and took 4 public strings for keys. The other 3 false alarms were a type name, which was changed. The scanner's rules were not touched | conductor, 2026-12-29 |
| T-014 files | `gallery.spec.ts`, `bundle.production.spec.ts` and the time limit files added | `pnpm test:a11y` needs a first test; the limits decision needs code and proof | conductor, 2026-12-29 |
| T-015 action | The commit of `actions/upload-artifact` v7.0.2 comes from workflow files on this computer and was compared with GitHub on 2026-12-29: `git ls-remote` gives the same commit for the tags `v7.0.2` and `v7` | A tag can be moved, a commit cannot | owner, 2026-12-29 |
| T-016 to T-020 files | Not in the task lists: `disclosure.ts`, `session-area.ts`, `uuid.ts`, `address.ts`, `network-failure.ts`, test helpers, `security-core.spec.ts` and its support files. `messaging/errors.ts` got `AppFailure` | Shared by several tasks, or needed for proof in a real browser | conductor, 2026-12-29 |
| T-017 session key | For a session-only key IndexedDB keeps a note with ID, origin and mode. It holds no part of the key and not its last four characters | The task says a session key leaves nothing in IndexedDB. The contract needs the state `gone` after Chrome was closed, and that needs a note | owner, 2026-12-29 |
| T-018 last edit | "Oldest" workspace means the one that was not changed for the longest time | No document defines it | conductor, 2026-12-29 |
| T-019 paths | From LinkedIn the gate refuses private pages (any part of the path that is exactly `messaging`, `inbox`, `mynetwork` or `custom-invite`, and `sales/chat`) and accepts every other path. Decided, see section 6 | Architecture §7.1 rule 1 says "on a supported path", but no approved document lists them | owner, 2026-12-25: also refuse `/sales/chat` and invitations; all other paths stay allowed; 2026-12-29: also all of `/mynetwork` and `custom-invite` |
| Mark, 5ff0990 | The mark is "Note in the corner" of `design/logo`, no longer an L with a dot | `docs/design/design-system.md` §6 shows the old one. It is approved and needs an approved change | owner, 2026-12-29 |
| T-019 without consent | These messages work without consent: `state.get`, `worker.health`, `page.open-setup`, `consent.*`, `data.*`, `secret.delete`, `voice.delete` | The user must be able to set up, look and delete without agreeing. Architecture rule 3 names no exception | owner, 2026-12-29 |
| T-019 Zod | `errors.ts` switches off Zod's code generation | Zod tries `new Function` at start-up. The CSP refuses that and reports a violation | conductor, 2026-12-29 |
| Review fix M3, too strict | `/posts/messaging`, `/company/inbox` and similar pages are private now. An earlier test said that `/posts/messaging` is not; it was changed | The review asks for any part of the path. Refusing too much is the safe side | conductor, 2026-12-29 |
| Review fix L1, errors | An unexpected error inside `withSecret` arrives as `work_failed` and no longer as itself. An earlier test said that it passes through; it was changed. Provider code must turn its failures into `NetworkFailure` or `AppFailure` | Only known kinds can be trusted not to hold the key | conductor, 2026-12-29 |
| T-021 files | `use-job.test.tsx` instead of `.test.ts`. Also changed: `gate.ts` (`recheckJob`), `background.ts`, three `worker.ts` files, `tests/setup/fake-port.ts` | The test needs a DOM. The runner must be connected, and consent is checked again before each send | conductor, 2026-12-29 |
| T-022, status codes | 403 and unknown 4xx, and `invalid_prompt`, become E9. A content filter becomes E10, a redirect E6, an unusable or missing key E1 | The architecture table does not name them | conductor, 2026-12-29 |
| T-022 files | `worker.test.ts`, `lendKey` in `worker.ts`, `registry.test.ts`, `domain/*.test.ts` | Tests of the listed code, and the vault errors must be translated inside the callback | conductor, 2026-12-29 |
| T-023, `destinationId` | SHA-256 of line, provider, model, address and search | The page receives it, so it must not show the address. The documents do not define it | conductor, 2026-12-29 |
| T-023, DL12 | A custom address on this computer has the contract icon `unknown` and the cloud icon on screen | Luddy cannot know whether that server sends the text on | owner, 2026-12-29 |
| T-023 files | `isLoopback` in `address-rules.ts`, provider names in `i18n/en/providers.ts` | One rule for the address in all places | conductor, 2026-12-29 |
| T-025, `state.get` | Added to `src/features/panel/worker.ts`, with `providers/application/stored-destination.ts` | An unknown address must open the first unfinished step, and no task before T-025 provides the state | conductor, 2026-12-29 |
| T-025 files | Also `routes.ts`, `luddy-mark.tsx`, `text-link.tsx`, `start.tsx`, nine screens with a title only in `src/features/*/ui`, and `app-page.spec.ts` | Later tasks fill the screens and need not change the shell | conductor, 2026-12-29 |
| T-025, `extension.css` | The `body` rule is no longer in a layer | Chrome gives the body of extension pages its own font and 75% size, which won against the layer. Inter was never used on real pages | conductor, 2026-12-29 |
| T-025, `classes.test.ts` | Now covers feature and entry-point screens too. Only there a file may have no classes at all | A screen can consist of components only. The check of `src/shared/ui` is unchanged | conductor, 2026-12-29 |
| Contract, `settings.save-provider` | The answer holds `destination` | A test needs the ID of a provider that is not active yet | conductor, 2026-12-29 |
| Job runner | A changed destination and a deleted key abort a job. Architecture 7.1 names fewer causes than NR-109 | NR-109 is the stricter one. A deleted key is reported as `destination_changed` | conductor, 2026-12-29 |
| Job runner, search calls | E4 for one call names the AI provider, also when a search service was slow, and a deleted search key aborts nothing yet | No search task is done yet | conductor, 2026-12-29 |
| `JobContext.store` | A deletion between its check and the commit of the write is not undone | Would need one transaction over consent and session storage | owner, 2026-12-29 |
| T-026 | If consent is there already, the page shows the points with "Continue". `consent.withdraw` has no handler yet | Withdrawal belongs to the settings task | conductor, 2026-12-29 |
| T-026, `privacy-draft.html` | A draft text written here, with a system font and a little CSS in the file | A static file cannot use the tokens. The policy itself needs the project owner | owner, 2026-12-29, as a draft only. The policy itself is still to be written before a release |
| T-028 | A provider becomes active only after a successful test | The safest reading: nothing goes to an untested place | conductor, 2026-12-29 |
| T-028 | Providers without an adapter are shown, disabled, with "Not in this version yet." Gemini is absent if the build leaves it out | Honest until their tasks are done | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-028 | After a reload the page does not know that a key is saved, so it must be typed again | `settings.get` comes with T-041 | conductor, 2026-12-29 |
| T-028, own texts | "Enter a model.", the saved-key hint, where to find a key, "Luddy could not save this, so nothing was sent." | The UX specification has none | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-029, own texts | Button "Choose where it appears", "This decides what Luddy may access.", "Luddy could not read the work of this tab.", "Luddy is ready." | SP3 gives only a title for a missing mode, and no words for the other cases | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-029 | The two tabs show their title and the text of the workspace only | T-032 and the research task fill them | conductor, 2026-12-29 |
| T-030 | An address that the user wrote into a draft stays when the draft is adjusted; any other becomes `[add your own link]` | SR-11 speaks of links "that the user did not select" | owner, 2026-12-29 |
| T-030 | Names without `https://` count as addresses only with a well-known ending or with a path | "Node.js" and a missing space after a full stop are no addresses. A rare ending without a path is not found | owner, 2026-12-29 |
| `security-core.spec.ts` | The signal test waits for the install record and counts messages of the worker only | The setup tab after the install sends messages too. The expected count is unchanged | conductor, 2026-12-29 |
| T-031 | Text above 12,000 characters is refused with E14 and nothing is sent. Above 50,000 the gate refuses it | Cutting and telling the user what is left out is T-039 | conductor, 2026-12-29 |
| T-031 | A draft request with `intentId` is refused | Findings came with T-085; since then a request needs a valid intent | conductor, 2026-12-29 |
| T-032 | SP1 offers a comment only: no choice between comment and reply, no other comments, no gaps, no "New drafts" | T-043 and T-044 add them. "Change" and a new request replace edited drafts without a question until then | conductor, 2026-12-29 |
| T-032, own texts | Heading "Drafts for “…”", field name "Draft: Add insight", "Three drafts are ready." | The UX specification has none | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-032, T-033 | Help texts name "Use selection in Luddy" | As specified, but the menu entry exists only with T-042. Pasting works | conductor, 2026-12-29 |
| T-032 | A draft field takes 12,000 characters, without a hint above LinkedIn's limit for a comment | No document names a hint | conductor, 2026-12-29 |
| T-033 | `#/finish` leads back to the first step that is still open. The step has no button for the side panel | Nothing says what an early visit shows. A button would be a useful addition | conductor, 2026-12-29 |
| T-034 | The setup lies in `support/set-up.ts`, used by the fixture in `support/setup.ts` | `scripts/dev.mjs` needs it outside Playwright's test runner | conductor, 2026-12-29 |
| T-034 | `scripts/dev.mjs` calls WXT's `createServer` with `mode: "dev"` instead of the command `wxt --mode dev` | Same build, but one program to stop | conductor, 2026-12-29 |
| T-034 | For its own run only, `scripts/dev.mjs` gives the build access to `api.openai.com`, which leads to the mock, and opens `font-src` and `connect-src` for WXT's server | Otherwise the first draft waits for Chrome's prompt, and the font and live reload are blocked. Manifests of other builds are unchanged | conductor, 2026-12-29 |
| T-035 | `x-api-key` is sent | The architecture names it. The current documentation prefers `Authorization: Bearer` and calls this one legacy, but accepted | conductor, 2026-12-29 |
| T-035 | A 400 with the documented words of a spend limit is E3, and "prompt is too long" is E14 | The documentation gives no code of its own for either | conductor, 2026-12-29 |
| T-036 | A bad key is E1 for 401 and for a 400 that names the API key. `quota_exceeded` is E7 as in the architecture, though the documentation means a daily quota | Documentation and architecture differ | conductor, 2026-12-29 |
| T-036 | The words for a text that is too long are a guess | The documentation gives none | conductor, 2026-12-29 |
| T-037 | Every model that is not known to be a cloud model gives E12 on a 403. For a cloud model it is E9 | Ollama also answers 403 when its cloud is switched off | conductor, 2026-12-29 |
| T-037 | The list of models is read again right before each send, and a changed fact stops the job | A cloud model must never be shown as local. A moment remains between that read and the request | owner, 2026-12-29 |
| T-037 | "context size" is matched beside "context length" | Both are in the source of Ollama that was read. RS-02 names one | conductor, 2026-12-29 |
| T-038 | `max_tokens` is sent, with 2,048 | The architecture names it. OpenAI itself calls it deprecated, but other servers know only this one | conductor, 2026-12-29 |
| T-038 | A server that is Ollama is refused with E9 and the reason `is_ollama` | The contract has no code for it. T-040 must show the text of RS-01 | conductor, 2026-12-29 |
| T-035 to T-038 | The setup screen shows providers without a form as "Not in this version yet." and disabled | Their forms come with T-040. `PROVIDER_FORMS` holds null for them until then | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-039 | The function is not used yet. The refusal of more than 12,000 characters stays | T-043 builds the notice. Text must not be shortened without telling the user | conductor, 2026-12-29 |
| T-039 | The target comment is counted before the post, and comments are taken as "nearest first" | It must never be cut. The documents define no order for the list | conductor, 2026-12-29 |
| Review H1 | Not covered on purpose: addresses in words or with spaces, encoded dots, phone numbers, names without an ending, and a dot before a short capitalised word ("sold it.In 2020") | No program makes a link of them, or they are ordinary sentences | owner, 2026-12-29 |
| Review H1 | Some ordinary text becomes a gap: "readme.md", "e.g.now", version "1.2.3.4". Only ASP.NET, ADO.NET, ML.NET, VB.NET and Socket.IO are excepted | Removing an injected link matters more | owner, 2026-12-29 |
| Review M1 | `settings.use-provider` now refuses a provider that has not passed a test. End-to-end tests therefore run the connection test in their setup | An untested provider must not become active | conductor, 2026-12-29 |
| Review M1 | An entered key that failed its test stays in the vault, encrypted, until it is replaced, kept or deleted | The user can correct the model and test again without typing the key | owner, 2026-12-29 |
| Review L3 | If settings and consent are both unreadable, `state.get` gives the reason `settings_and_consent_unreadable` | The panel must know whether the user has agreed | conductor, 2026-12-29 |
| T-040 | New message `settings.list-models`; `settings.get` also gives the place of each provider and what was only tried; `secret.set` carries the address (review M3) | The contract had no message for a list of models, and a key must not reach another address | conductor, 2026-12-29 |
| T-041 | `settings.remove-provider` has `onlyTried`; `secret.delete` deletes the saved and the tried key | A tried entry must be removable alone, and nothing may stay after "delete" | conductor, 2026-12-29 |
| T-041 | Badges: Cloud, On this device, Another computer, Not confirmed | "Local" only means "not cloud" | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-042 | Text from a page waits in a record of its own, `incoming`, and not in the workspace. `workspace.get` gives both | In the workspace it would replace the drafts | conductor, 2026-12-29 |
| T-042 | At most 5 openings of the setup in a minute, for all pages together. An open setup tab is used again | The review asked for a limit; no document names a number | conductor, 2026-12-29 |
| T-042 | A selection replaces text that is stored nowhere only after a question, as text of the card does. In a reply it goes into "Post text" | Typed text must not be lost. Changed on 2026-12-29 in db0c9da; before, it was replaced at once | owner, 2026-12-29 |
| T-043 | Draft and adjust jobs carry `isPartKnown`. Without it the worker refuses text that it would have to cut (E14) | Text is never shortened without the notice | conductor, 2026-12-29 |
| T-043 | `state.get` gives the text budget and therefore asks Ollama for its model, with a limit of 2 s and without any text of the user | The notice must stand there before sending | conductor, 2026-12-29 |
| T-043 | Comments are separated by an empty line and sent with the role "Commenter" | Who wrote a pasted comment is not known | conductor, 2026-12-29 |
| T-043 | "Discard" keeps findings and text that waits | The question speaks of the drafts only | conductor, 2026-12-29 |
| T-044 | Draft jobs carry `replaces`. If edits were made elsewhere while a paid request ran, the new drafts are lost, not the edits | AC-006c | owner, 2026-12-29 |
| T-044 | An adjusted draft counts as edited, and its first text is kept | "New drafts" must ask then too | conductor, 2026-12-29 |
| T-044 | One request at a time: while one draft is changed, "New drafts" and the other drafts' "Shorter" wait. Reading, typing and copying go on | AC-006 allows one busy row | conductor, 2026-12-29 |
| Security review H1 | A symbol or emoji directly before an address goes away with it. "e.g.co-founder" and a Korean sentence without a space after the dot become a gap | Removing an injected link matters more | owner, 2026-12-29 |
| T-045 | A claim that was not checked keeps its `query` in the contract | "Check this claim" needs it (AC-014f) | conductor, 2026-12-29 |
| T-045 | A verdict needs a named source whose words the comparison has seen, not only a known ID | Without words there was nothing to compare | conductor, 2026-12-29 |
| T-045 | Research reads the post alone, or the answered comment if there is no post. More than five claims are cut to the first five, not refused | R-011 speaks of one post and at most five claims | conductor, 2026-12-29 |
| T-046, T-049 | Files are named by their job: `research-jobs.ts`, `check-claims.ts`, `search-access.ts` and others, not `claims-job.ts` and `search-job.ts` | Both modes share the first step | conductor, 2026-12-29 |
| T-046 | Research about another text is refused (`edited_drafts`) while the tab holds edited drafts. Unedited drafts for another text go | One tab holds one text, and AC-006c forbids losing edits | conductor, 2026-12-29 |
| T-047 | The adapters of OpenAI and Anthropic now export their address, headers, limits, error rules and reading of the answer. The task allows additions in the new file only | The alternative was a second copy of the error rules. The bodies of the old requests did not change | conductor, 2026-12-29 |
| T-047 | OpenAI gives no words of a page. The words are what the model wrote right before the link to that page. Pages come only from the list of the search | Without them no claim could get a verdict with OpenAI | owner, 2026-12-29 |
| T-048 | The ID `tavily` stays in every build, in the list of known names of the message contract. Name, address, texts and adapter do not | A stored choice must stay readable in a build without the service (AC-030d) | conductor, 2026-12-29 |
| T-048 | The link for prices goes to the page about credits in Tavily's documentation | It is the page that was read | conductor, 2026-12-29 |
| T-049 | The first search runs alone. The others start when it has ended | AC-014d: no second search after a failure. It costs the time of one search | conductor, 2026-12-29 |
| T-049 | Checks stop after 95% of the job's limit (228 s) | The rest is for storing what is finished | conductor, 2026-12-29 |
| T-049 | After an error that would come again (key, credit, connection, limits, access) no new claim is started. If no claim was finished and a search failed, the result is "claims only" | AC-014d and the user's costs | conductor, 2026-12-29 |
| T-046, T-052 | A verdict says "Based on OpenAI's summary of these pages. Open a source to check." when its evidence is what the searching model wrote (`summarisedBy`) | Review finding H3. ADR-0006, line 39, takes these words for words of the page and needs a correction through an approved change | owner, 2026-12-29. ADR-0006 still needs its correction |
| T-046 | A claim has at most 500 characters | Review finding M4. No approved text has a limit | conductor, 2026-12-29 |
| T-046, T-047 | Queries hold no web or mail address, also none of the post. A name such as "Booking.com" stays as words without the dot. A claim with nothing left to search for is not listed | Review finding M4 | conductor, 2026-12-29 |
| T-047 | A search that Anthropic pauses (`pause_turn`) is not continued. What was found is used | Going on needs another request, beyond the approved 11 | conductor, 2026-12-29 |
| T-048 | A production build has no search service unless a switch asks for one. A release channel with that switch does not build | Review finding M2 | conductor, 2026-12-29 |
| T-050, T-052 | `settings.accept-search-notice` carries the service that the user has read about, and the notice is stored for this service. After a change of the provider and back it is needed again | R-014, review finding M1 | conductor, 2026-12-29 |
| T-050 | ST2: the links to the prices stand below the choice, not inside its labels. The texts for the test, for the removal and for the time until a test works are new. An error of a service offers "Try again" where the table says "Switch provider" | A link inside a label cannot be used well with the keyboard. Another AI provider does not repair a search service | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-052 | A research job can carry `replaces`, the drafts that the user gave up | Edited drafts are never lost without a question | conductor, 2026-12-29 |
| T-052 | Texts that ux-spec does not have: the question about edited drafts, the claims-only notice when a search exists but did not run, "Listing the claims takes 1 AI request.", "Comparing 5 claims with their sources" for screen readers, and "and no search" | States without a text in SP2 | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-052 | "Research again" repeats the cost only, not the whole notice | RS-17. The notice comes again when the service changes | owner, 2026-12-29 |
| T-053 | The set is in `tests/injection/*.test.tsx` and needs jsdom | Each case also reads the real screen | conductor, 2026-12-29 |
| T-054 | The journeys are in three files: `side-panel.spec.ts`, `research.spec.ts` and `search-settings.spec.ts`. E13 stays with the unit tests, because the test build has all host permissions | Short tests of their own | conductor, 2026-12-29 |
| T-055 | `smoke.spec.ts` and `slice.spec.ts` use other selectors | The new feed has several comment boxes | conductor, 2026-12-29 |
| T-055 | The fixture that refuses text puts its old text back on `input`. It first cancelled `beforeinput`, but in the pinned Chromium that did not stop text inserted by a script | It must be a case that can happen | conductor, 2026-12-29 |
| T-056 to T-059 | More files than the tasks list: `dom.ts`, `text.ts`, `parts.ts`, `room.ts`, `adapter.ts` and the helpers of the tests | Small files with one purpose each | conductor, 2026-12-29 |
| T-059 | A `ResizeObserver` on posts, beside structure and visibility | Without it a trigger could cover something after a change of width. It reads sizes only | conductor, 2026-12-29 |
| T-059 | No `aria-controls`, and no "Luddy, drafts kept" look | There is no card and there are no kept drafts yet: T-061, T-062 and T-065 | conductor, 2026-12-29 |
| T-059 | Luddy's tokens are on an element inside the shadow root, not on `:host` | Rules of the page for the host win against `:host`, so its own `--primary` would change Luddy's colours | conductor, 2026-12-29 |
| T-060 | A failed removal of the access shows E9 with the reason `access_kept` | The design has no text for it | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-061 | The trigger is moved with `translate` from its natural place and has no `left` or `top` | It then stays with its post when something above grows. It has no event of its own to react to | conductor, 2026-12-29 |
| T-062 | `page.view-state` can ask Ollama for up to 2 s before a trigger shows | The destination line must say where the text goes | conductor, 2026-12-29 |
| T-062 | An open card listens to `visibilitychange` of the page, and React adds `selectionchange` | RS-03 asks for a new look when the tab comes back; design-system §8 wants no listeners on the page. No text is read by either | owner, 2026-12-29, for the first release only, which has no in-page mode. Open again before in-page mode is released |
| T-062 | New texts: page not loaded, no answer, panel not opened, post gone, edits in another card, "Show text to send" and "Hide text to send" | The design names no words for these states | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-062 | No Discard button in the card | The drafts belong to the tab, and the side panel has it | conductor, 2026-12-29 |
| T-062 | Edited drafts of card A stay in the memory of the page after card B replaced the stored set | They are never lost without a question, but they are gone after a reload, and the card says "not saved" | owner, 2026-12-29, for the first release only, which has no in-page mode. Open again before in-page mode is released |
| T-063 | The limit for page messages (240 a minute for a tab, 1,200 for all) is counted in memory and leaves no note in the diagnostics | The side panel opens only if nothing is waited for before. A flood would fill the diagnostics. A worker that starts again counts from zero | conductor, 2026-12-29 |
| T-064 | The visible word is "Change"; its accessible name is "Change comment" | The destination line has a "Change" too | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| Review M1 | In the page Luddy uses the fonts of the system, not Inter. `font.ts` and its size budget are gone, also from `scripts/ci-workflow.test.ts` | Design-system §3 asks for Inter and architecture §4 and §8 name the font script. A page can replace a named font or see that it is loaded. The documents need a correction or another decision | owner, 2026-12-29, for the first release only, which has no in-page mode. Open again before in-page mode is released |
| T-065, T-066 | `sync.ts`, `card-errors.tsx`, `route-watch.ts`, `research-action.tsx`, `in-page/worker.ts` and `kept-drafts.tsx` do not exist; the test is `card-changes.spec.ts`, not `card-sync.spec.ts` | The parts are small and stand in files that exist | conductor, 2026-12-29 |
| T-065 | A card that is open when Luddy is updated stays until the page is loaded again | The old script loses its connection, and removing the card would throw unsaved edits away | conductor, 2026-12-29 |
| T-066 | New message `page.report` and new event `work.changed`; `page.open-panel` keeps the origin `selection` | Architecture §7.1 does not name them. The panel must learn that a page is not recognised, and that drafts were made in the page | conductor, 2026-12-29 |
| T-068 | The production test is `page.production.spec.ts`, not `production.spec.ts` | `playwright.config.ts` runs only `*.production.spec.ts` on the production build, and may not be changed | conductor, 2026-12-29 |
| T-068 | No second extension `hostile-extension`. The hostile code runs as a content script of Luddy itself | Chrome gives it the same identity as Luddy's own script, which is the stronger attacker. A second extension could not send as Luddy at all | conductor, 2026-12-29 |
| T-068 | For the production build the test copies the package and lists the access to LinkedIn as required | Playwright cannot press Chrome's permission prompt. The manifest itself is compared with the snapshot in its unchanged form | conductor, 2026-12-29 |
| Review M4 | If the page does not show clearly which comment is answered, nothing is inserted, also when the user has selected the comment (AC-010b) | A reply to the wrong person is worse than a copy by hand. Copy works | conductor, 2026-12-29 |
| Review L3 | A post without identity loses its drafts, and a running job, when its card folds | Nothing ties the drafts to that post | owner, 2026-12-29, for the first release only, which has no in-page mode. Open again before in-page mode is released |
| T-059, T-067 | On a page that is never idle, Luddy takes up to 5 ms at a time, at most about once a second | One step a second made triggers and cards many seconds late | conductor, 2026-12-29 |
| T-067 | After inserting, Luddy waits for the next frame, at most 2 s more | A busy browser had not yet run the editor's own code after 100 ms, and Luddy said "Inserted" about a text that was then changed | conductor, 2026-12-29 |
| Security review L1, L3 | Not done exactly as the finding proposed | See the table "Security review of T-050 to T-054" in [implementation-history.md](implementation-history.md) | owner, 2026-12-29 |
| T-069 | The form checks its fields with its own small functions, not with the Zod contract | The page stays small. A test compares both at every limit | conductor, 2026-12-29 |
| T-069 to T-073, review M1, H2 | Own texts: damaged voice, too long phrases, "One on each line.", "Clear your voice?", "Discard your changes?", the question about new text, why Insert is missing, and several lines of ST5 | The design names no words for these states | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-069 | A damaged voice is shown as damaged and can be cleared; drafts go on without it | No document names this case | conductor, 2026-12-29 |
| T-070 | The panel gets only the sizes of the writing samples, not the samples | Only the app page may get the voice back. The sizes are enough for the notice about left-out samples | conductor, 2026-12-29 |
| T-070 | The in-page card has no notice about left-out samples | In-page mode is not in the first release | owner, 2026-12-29, for the first release only, which has no in-page mode. Open again before in-page mode is released |
| T-071 | "Check this claim" counts as a request, not as `research_shown`. A failed connection test counts nothing. A job refused by a rule counts as `request_failed` with its own outcome | RS-10 calls it one job for one claim. A refusal has sent nothing, so a failure rate must leave these outcomes out | conductor, 2026-12-29 |
| T-071 | `isFlagDeleted` is a new field of the activation record | Architecture's data model does not name it. Without it a deleted flag would be worked out again | conductor, 2026-12-29 |
| T-072 | The message `data.list` gives the settings, the search notice and the damaged records, not only whether settings exist | ST5 asks for the values | conductor, 2026-12-29 |
| T-072 | "Usage summary" has no section yet; the totals stand in the list | It came with T-084 | conductor, 2026-12-29 |
| T-073 | That writes are stopped is remembered in the memory of the worker | Work in flight ends with the worker, and the next one finds no consent. Storing a mark would leave something behind | conductor, 2026-12-29 |
| T-073 | "Everything was deleted" shows once, and not after a reload of the page | It is kept in the page's memory, because nothing may be stored | conductor, 2026-12-29 |
| T-070 | J5 is in `side-panel.spec.ts`; `voice.spec.ts` holds the states of ST3 | Asked for by the conductor | conductor, 2026-12-29 |
| L1 | New texts in ST5 ("Tried, not saved" and similar) and two message fields, `triedSecrets` and `triedProviders` | Without them ST5 hides something that is stored | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| L2 | Changed on 2026-12-29: a draft that repeats a writing sample is no longer refused. It is shown with a warning at it, and the other two drafts stay. The mark stays through later changes. The contract has a new optional field `quotesSample` on a draft | The user has paid for the drafts. The check never was a defence against a hostile post | owner, 2026-12-29, also the words of the warning |
| T-074 | Usage counts are written without waiting for the disk (`relaxed`) | Waiting made each request up to 2.5 s slower. After a power cut the last counts can be missing. Keys, consent and settings still wait | conductor, 2026-12-29 |
| T-075 | Lighthouse reads the built pages from this computer's loopback address, with the extension's CSP and recorded answers | Lighthouse 13.8.0 cannot measure a `chrome-extension:` page (`NO_NAVSTART`). Architecture §8 allows this way | conductor, 2026-12-29 |
| T-077 | OB2 and ST4 have a second set of pictures | They look different in the build of release 1 | conductor, 2026-12-29 |
| T-077 | The snapshots take about 15 MB in the repository | One picture for each state, width and theme | conductor, 2026-12-29 |
| T-078 | Each text area stands in a form of its own with `autocomplete="off"` | It is the only way to keep Chrome from writing its text to the profile | conductor, 2026-12-29 |
| T-074 to T-078 | More helper files than the tasks name, see section 1 | Shared parts of the sweeps | conductor, 2026-12-29 |
| T-079 | `wxt.config.ts` asks for the approvals in every build for a channel, and WXT's own zip command makes no package | Without it a package could be made past `release:package`. The file is outside the task's area | conductor, 2026-12-29 |
| T-079 | An approved part must also be switched on by name; a part that is switched on without its approval stops the command | Two separate acts, so that no part comes in by accident | conductor, 2026-12-29 |
| T-079 | In-page mode has a blocker for H1 in the check, and no search service can be released without a change of the code | H1 and S1 are open. An entry for C1 or Q8 alone must not be enough | conductor, 2026-12-29 |
| T-079 | A package needs a commit without open changes, and a privacy policy address that is public | Otherwise nobody can say what was approved. The address is not opened by the check | conductor, 2026-12-29 |
| T-079 | Extra files `package-release.test.ts`, `tests/setup/project-copy.ts`; `readManifest` is exported; one line of the command has a coverage exception | A test starts that line as a process | conductor, 2026-12-29 |
| T-080 | Each test build runs in a copy of the project; `part-builds.ts`, `selection.ts` and a changed `fixtures.ts` | WXT writes `.wxt/` at each build, so builds at the same time disturbed each other. `without-in-page.test.ts` was changed too | conductor, 2026-12-29 |
| T-080 | The test of AC-030d deletes Chrome's copy of the old worker before it starts the new build | For a folder Chrome goes on with that copy. A real update from the store installs a new worker. That itself is not tested | conductor, 2026-12-29 |
| T-081 | `probe-context-menu` is `.mjs`, with `right-click.py`, `tests/e2e/support/context-menu.ts` and `scripts/jsdom.d.ts`; `content-rule.ts` was taken out of the fixture tests | The native menu needs real clicks. No dependency was added | conductor, 2026-12-29 |
| T-081 | `sanitize-fixture` keeps a few words of labels, such as "comment", keeps only the three `data-` names that the page adapter reads, and refuses a page saved inside the project | The page adapter looks for these words. The other two keep personal data out | conductor, 2026-12-29 |
| T-082 | "Confidently wrong" is read as: Luddy says supported or disputed, and the human label differs | Luddy shows no degree of confidence, and the PRD does not define the term | owner, 2026-12-29 |
| Review L4 | New text in ST5 | The old one was not true | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| Review L1 | Fields for keys say `autocomplete="off"` in the component, not only in each caller | `accessibility.md` wants password managers to work. The behaviour is the same as before | conductor, 2026-12-29 |
| T-079 | `check-manifest.test.ts` builds in a process and a copy of its own | Its builds inside the test process spoiled the coverage of the release check | conductor, 2026-12-29 |
| Review L5 | New script `test:e2e:first-release` in `package.json` and a CI job of the same name | Protected file. The list of commands in the constitution does not have it | conductor, 2026-12-29 |
| Review M1 to L5 | `release:package` is two scripts now; `build-release.mjs` is new and refuses to run where a `.git` folder is | The half that checks and builds must come from the commit | conductor, 2026-12-29 |
| Review M1 to L5 | The command needs `git`, `tar` and `pnpm`, and every package of the lockfile in pnpm's store. It installs about 400 MB into the temporary folder and removes them | Installed packages can be changed without a trace | conductor, 2026-12-29 |
| Review L9 | A variant after a digit, `#` or `*` that makes no key is removed | It has no use in spelling | conductor, 2026-12-29 |
| Review L10 | The controls that place hieroglyphs are removed; the hieroglyphs stay side by side | A newer font may draw them as nothing | conductor, 2026-12-29 |
| Test harness | A browser is started again if Playwright does not see a worker that answers, and the connection test of the setup is repeated after `ERR_NETWORK_CHANGED` | `standards/testing.md` §6 forbids a retry of a test until it passes. Neither repeats a test, both are bounded and printed, and Playwright's `retries` stays 0 | conductor, 2026-12-29 |
| OB1 | A status line "Saving" while the consent is stored | ux-spec names only the progress in the button; §6 of it wants no progress without text | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| OB2 | The same status line "Saving" while the mode is stored; "Waiting for Chrome's permission prompt" stays while Chrome asks | As for OB1 | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| Test harness | The opening of a page is tried again, at most three times and printed, if Playwright's error starts with exactly `net::ERR_NETWORK_CHANGED` | Asked for by the conductor after the two red runs. No test, click or assertion is repeated | conductor, 2026-12-29 |
| Test harness | A visit of the policy test is made again if all of its faults are files lost to `ERR_NETWORK_CHANGED` | Asked for by the conductor. A violation of the policy is never dropped | conductor, 2026-12-29 |
| Release package | `privacy-draft.html` is missing from every build that has the address of the policy | Nothing links to it there, and it says that it is not the policy | conductor, 2026-12-29 |
| T-084 | `data-settings.tsx` changed; own texts, among them "Counts only, with no post, draft or name. Luddy sends this to nobody." and the ones for damaged counts and for saving | The section stands on ST5; the documents give no words for these states | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-084 | After "Save file" Luddy says "Chrome is saving the file.", not that it is saved | Without the `downloads` permission Luddy cannot learn it | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-085 | Files outside the listed area changed: `answers.ts`, `prompt.ts`, `draft-budget.ts`, `findings.ts`, `research/worker.ts`, `tests/setup/research-results.ts` | The rules for findings meet the request there | conductor, 2026-12-29 |
| T-085 | Claims with "insufficient evidence" and sources can be chosen. They go as "not settled", without a reason | R-027 asks for sources only | owner, 2026-12-29 |
| T-085 | The model gets titles and dates, never an address. With links on, the first source of each finding stands below each draft, up to 600 characters in all; one that does not fit is left out, and the user is told (security review of 53931b7) | Addresses come from the registry only | conductor, 2026-12-29 |
| T-085 | An intent is used up also if its request fails | It may be used once. "Try again" makes a new one | owner, 2026-12-29 |
| T-086 | **The drafts always open in the side panel, never in the card (IP2)** | It needs changes in the page outside this task, could pay twice, and H1 is open. The first release has no card | owner, 2026-12-25: always the side panel |
| T-086 | Files outside the listed area changed: `panel.tsx`, `research-tab.tsx`, `use-research-work.ts`, `use-draft-work.ts`, `draft-parts.tsx`, `draft-tab.tsx`, `text-budget.ts`; new `use-draft-job.ts`, `draft-with-findings.ts` | The choice leads from one view to the other | conductor, 2026-12-29 |
| T-086 | "Draft with findings" stands there if none is chosen; own words for the boxes, the title and the help about links | The documents name only "Draft with 2 findings" | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| T-086 | The choice is offered only while the result is about the text that is shown | Otherwise the drafts would be about another text | conductor, 2026-12-29 |
| Review of 657c44b | The package is built below `~/.cache/luddy-release/`, and `scripts/stay-inside.mjs` is new | Finding 1 | conductor, 2026-12-29 |
| T-087 | `test:e2e:first-release` also names `summary` and `findings`; `package.json` is a protected file | Asked for by the conductor | conductor, 2026-12-29 |
| T-087 | The old report was moved to `docs/reports/implementation-history.md`; this one follows the template | Asked for by the conductor. The history is unchanged below its note | conductor, 2026-12-29 |
| Review of 53931b7, 1 and 6 | `release:package` refuses if a folder above the build folder holds `node_modules`, and it goes up from the real place of the cache | Vite and Tailwind took a package from there. Somebody with a `node_modules` in the home folder must move it before a release | conductor, 2026-12-29 |
| Review of 53931b7, 2 | New file `withheld-links.ts`. When a draft is changed, the model gets **no** address of it, also none that the user typed. Until 6ca8931 this held only for drafts with source links. All come back as the user left them. A draft of links only is refused, and one whose links leave less than 100 characters gets E14 | A page chooses the words of its address. Which address the user has changed cannot be told apart with certainty. And a model could turn an address of the user into another one (gate review 2) | conductor, 2026-12-29 |
| Review of 53931b7, 2 | A link between the words goes to the model as a mark such as `[link 1]`. If the model drops the mark, the link stands below the draft | The place would be lost otherwise | conductor, 2026-12-29 |
| Review of 53931b7, 2 and 3 | The contract has two more optional fields: `links` in a stored set of drafts, `linksLeftOut` in the result of a draft job | The worker must know which links code has added, and the panel how many had no room | conductor, 2026-12-29 |
| Review of 53931b7, 3 | New text: "1 source link was left out because it does not fit." and "N source links were left out because they do not fit." It stands below the heading of the drafts and is announced with "Three drafts are ready." | No document has words for it | texts: owner, 2026-12-29, as listed in `texts-for-review.md` |
| Review of 53931b7, 4 | `intentId` is no longer in the page's draft request and `pendingIntentId` no longer in `page.view-state`; architecture §7.1 still names `intentId` for both | No card uses them. In-page findings would need them again | conductor, 2026-12-29 |
| Review of 53931b7, 5 | The space of Ogham stays like a letter, also in rows. Up to two wide spaces (U+3000) stay at the start of a line | It is drawn as a line; Chinese paragraphs begin with two | conductor, 2026-12-29 |
| Review of 9519e6f, M1 | Text that touches a link gets a space, also in Chinese or Japanese text and behind the user's own words; if the addresses would still read differently, every link from between the words goes below the draft | An address must never change. The place of a link and its spacing matter less | conductor, 2026-12-29 |
| Review of 9519e6f, low c | If a model writes `[link 1](words)`, the words in the brackets are dropped | They are the target of a Markdown link and no text of the user | conductor, 2026-12-29 |
| Review of 9519e6f, low d | A draft of links only says "This draft has only links, so there is nothing to change." The policy reasons have a new one, `only_links`, that RS-16 does not name | The old text gave no cause. Changed on 2026-12-29 in db0c9da | owner, 2026-12-29 |
| Review of 9519e6f | `pendingIntentId` is gone from the session store | Only tests used it | conductor, 2026-12-29 |
| Consent text (OB1) | A build without in-page mode says "Luddy reads only the text you select or paste. It does not read in the background, private messages or profiles." Its fourth point says "Text you select or paste is sent as it is, including any names." The version of this text is 2; the text of a build with in-page mode has version 3, so that a consent to one never counts for the other. Builds with in-page mode keep the text of ux-spec | Such a build cannot read a post. ux-spec itself is unchanged and needs an approved change | owner, 2026-12-25. The words of the fourth point: owner, 2026-12-29 |
| Private pages | My Network as a whole and the page for an invitation note are private too. The owner named invitations on 2026-12-25, not these addresses | The reviewer says that pending invitations and their notes are listed there. The owner had left all paths open that are not named, so this reads the word "invitations" more widely. The owner was asked on 2026-12-29 and agreed | owner, 2026-12-29 |
| Private pages, text | On every private page, also with invitations and in the chat of Sales Navigator, Luddy says "Luddy is off on LinkedIn pages with private messages." ux-spec and requirements.md (AC-024) still have the older words | The older words were not true for invitations. Changed on 2026-12-29 in db0c9da | owner, 2026-12-29 |

## 6. Known issues & risks
### Cut and moved
- **No task was cut.** The optional tasks T-084 to T-086 were built; T-086 opens the drafts in the panel only.
- **Not in the first release by the owner's decision:** everything in LinkedIn's page. That is R-028, and the page part of R-001 to R-003, R-007, R-008, R-010, R-017, R-024 and R-032. The code stays and is tested, but a channel build leaves it out.
- **Left out of the first release because nobody has approved them:** Gemini (Q7) and Tavily (Q8).

### Open defects
- **High, blocks any release with in-page mode (H1):** a page can find out what stands in the card with `window.find()`, letter by letter, and can write into the draft box with `document.execCommand` while the card has the focus. A page can also lay something over the card, so that a real click of the user costs money. The sentence "Page scripts cannot read the shadow root" in `docs/architecture/architecture.md` is wrong and needs an approved correction.
- **Medium, in-page only:** text selected in LinkedIn's floating message window is accepted by the worker. In side-panel-only mode Luddy cannot see where a selection was made, so the gap is in the first release too.
- **Low:** browser tests can fail when the network of this computer changes during a request (`ERR_NETWORK_CHANGED`), see section 2. Seen in `drafting.spec.ts:63` and `edits.spec.ts:19`.
- **Low, unstable tests:** `in-page-safety.spec.ts:56` "named-box" (the page crashed once on Chrome 116, cause not known; QA repeated it 40 times without a fault) and `slice.spec.ts:240` (once too slow on Chrome 116). QA repeated both 40 times without a fault. The conductor watches them.
- **Low:** in Chrome 116 up to half a second of typing can be lost if the panel closes while a draft has the focus.
- **Low:** a key kept "only until Chrome closes" must be entered again if the worker ends between two writes after a test.

### Decisions the owner has to make
1. **LinkedIn itself (R1, C1):** no one has compared Luddy with LinkedIn's terms, real markup or editor.
2. **Allowed LinkedIn paths:** decided on 2026-12-25. Private pages, among them `/sales/chat` and `/mynetwork/invitation-manager/`, are refused; all others are accepted. Since 2026-12-29 all of `/mynetwork` and `custom-invite` are refused too (section 5): confirmed by the owner on 2026-12-29.
3. **Consent text of the first release:** decided on 2026-12-25 and changed (section 5). `docs/design/ux-spec.md` still has the old text only and needs an approved change.
4. **Permission `scripting`:** the first release asks for it and never uses it. The owner agreed on 2026-12-29 to remove it. NR-108 fixes it for every build, so that needs the change proposed in `openspec/changes/first-release-documents`.
5. **Search by OpenAI or Anthropic (S1), Gemini (Q7), Tavily (Q8).** Nothing is in `release/policy.json`, so no package can be made.
6. **Languages:** Luddy removes direction marks and U+200B. Hebrew or Arabic mixed with other text can stand in the wrong order, and Thai and Khmer lose places for a line break. To keep them would open a place to hide text.
7. **Changed sentence on ST5** and all other pictures: accept them.
8. **Texts without a document behind them:** approved on 2026-12-29 (section 5, `docs/reports/texts-for-review.md`).
9. **Drafts from findings:** decided on 2026-12-25: always in the side panel.
10. The gaps marked `[OWNER: …]` in `docs/release`. The drafts there were reviewed by nobody.

### Known limits
- All providers, models and searches are proven against made-up answers written from documentation. It is not known whether OpenAI counts the places of its links as JavaScript does, nor how often a real model obeys an order in a post.
- The vault key lies in the same Chrome profile as the data. It protects against a look at the files, not against malware or a copy of the profile. A profile that used a build before T-078 may still hold old text in Chrome's own files.
- Between two words one of 15 kinds of space can stay (4 bits), and signs that a script needs can carry 1.6 to 4.3 bits a letter that nobody sees.
- A changed draft keeps every address that stands in it, also one that the user would have liked the model to drop.
- The release command trusts `git`, `tar`, `node`, `pnpm` and pnpm's store on this computer; `release/README.md` lists what it does not cover. A real package was never made.
- `htmlparser2` 10 runs with `domutils` 4 by an override. Its makers do not test that pair. It is used while building only.
- A picture may differ by 1 % before a test fails.
- `pnpm test:e2e:first-release` replaces `.output/e2e`. Run `pnpm build:e2e` afterwards.
- More notes on single tasks are in the history, section 6.

### Not run
From "Checks not run by the automated suite" in `specs/requirements.md`. **None of these has been run, by anybody.**

| Check | Who | Result |
|---|---|---|
| The CI workflows themselves (`ci.yml`, `nightly.yml`) | QA reads the runs | `ci.yml` is green on 9eefbd7. **`nightly.yml` has not run on GitHub;** its command passed locally |
| Chrome's own permission prompt for LinkedIn and for a provider host | QA, with a synthetic page | **not run.** Playwright cannot click it |
| Native right-click item on Chrome 116 and current | QA, `scripts/probe-context-menu` | **not run.** The menu is outside the page |
| Branded Chrome (current and previous) and Edge smoke test | QA | **not run.** Branded Chrome no longer loads an unpacked extension from the command line |
| Screen readers: NVDA on Windows, VoiceOver on macOS; both systems in general | QA; project owner to supply machines | **not run.** Not available on the development machine |
| Real Ollama: `truncate`, the "too long" answer, blocked origin, cloud model detection | QA, on a machine with Ollama | **not run.** Ollama is not installed here |
| Real KoboldCpp or another local server against RS-01 | QA, on such a machine | **not run.** Checked in source only |
| Each shipped cloud provider and search service with a real key, synthetic text only | Project owner authorises keys and cost | **not run.** Paid calls and terms (R6, Q7, Q8) |
| LinkedIn's real markup, editor and content security policy (C1) | Project owner, after deciding R1 | **not run.** No LinkedIn access is allowed |
| Draft quality on ≥ 30 synthetic posts; verdict quality on ≥ 50 public claims | Project owner or QA, with a real model | **not run.** Needs a model, and evidence for verdicts |
| Moderated test with 5 people; 5 interviews | Project owner | **not run.** Needs people |
| Store review, legal advice, provider data terms | Project owner | **not run.** Outside engineering |

Also not run: a review of the changes of T-087 by somebody else; `node scripts/probe-context-menu.mjs` in this task (an earlier run passed on Chrome 116 and 160, see T-081; branded Chrome never); `pnpm check:release` and `pnpm release:package` for the real project, which refuse without the owner's entries.
