# Technical Plan — Luddy

## 1. Approach
Luddy is one Manifest V3 package without a server. The service worker is the application core; the page scripts, side panel and app page are thin clients that send it messages. The plan follows the PRD's build order (§7): consent, storage and providers with mocks, then the full side-panel-only flow, then in-page mode, then voice, data control and hardening.

Patterns that every task relies on:

| Pattern | Rule |
|---|---|
| Contracts first | Message, job and error schemas (T-008) and the provider interface with its contract suite (T-022) exist before the features that use them |
| One gate, one fetch, one vault | T-019, T-020 and T-017. ESLint forbids going round them (T-002) |
| Rules as pure functions | Destination line, text budget, gaps, verdict rule and drafting schema have no React and no `chrome.*` |
| Stubs created once | The gate, app page, side panel, provider registry and mock server create empty modules for each feature. Later tasks fill their own file, so tasks can run in parallel |
| Same ledger, two surfaces | `DraftLedger` is built for the side panel and reused in the page card |
| Worker events | A typed channel inside the worker (T-019) carries `extension.installed`, `job.finished` and `draft.used`. Usage counts subscribe to it (T-071), so no feature is edited for counting. T-026 stores the install time |
| Build parts | Search services, Gemini and in-page mode are switched at build time. Screens read the parts and the service description, never a service name |

**Additions to architecture §5.** `src/features/<feature>/worker.ts` holds a feature's message handlers. `src/features/panel/` holds the side panel's shell logic. Text resources are one file per area under `src/shared/i18n/en/`, joined by `en.ts`. `tests/` also holds `gallery/`, `lint/`, `lighthouse/`, `security/` and `evaluation/`.

**Early working product.** T-034 ends M1 with a complete path in the real unpacked extension: install, consent, side panel only, one provider (mock), paste, three drafts, copy. OpenAI is the first adapter because it cannot be cut and also has native search.

**Search is open (S1).** The plan builds both cases: native search for OpenAI and Anthropic (T-047), and a replaceable service list with a Tavily adapter tested on mocks (T-048). T-080 checks real builds without a service, without Gemini and without in-page mode. Which of them ships is the project owner's decision; the release check (T-079) leaves out everything that lacks an approval.

## 2. Milestones
| Milestone | Scope (requirement IDs) | Exit criteria |
|---|---|---|
| M0 Foundations (T-001 to T-015) | Repository, CI files, token pipeline, contrast check, DS primitives, build validation, contracts, text resources, mock server, extension test harness. NR-004, NR-008, NR-010, NR-012 to NR-015, NR-103, NR-108, NR-115, NR-122, NR-123 | `pnpm verify` green on the scaffold; both browsers load the unpacked extension; tokens compiled; every DS component built and tested; manifest equals the snapshot |
| M1 Consent, storage, first provider, vertical slice (T-016 to T-034) | R-016, R-017 (side-panel path), R-034; first part of R-004, R-005, R-009, R-018 to R-020, R-023, R-032, R-033 | T-034 passes on both browsers; declined consent sends nothing; marker key not found in messages; axe clean on the slice's screens |
| M2 All providers, J1 to J3 in side-panel-only mode (T-035 to T-054) | R-005, R-006, R-010 to R-015, R-018 to R-021, R-023, R-029 to R-031, R-033 | All five adapters pass the contract suite; J1, J2 and J3 end to end with the page's DOM unchanged; ≥ 30 injection cases pass; verdict rule at 100% |
| M3 In-page mode for J1 and J2 (T-055 to T-068) | R-001 to R-003, R-007 to R-010, R-017, R-024, R-028, R-032, R-033 | Comment and reply finished in the page without the side panel; all spies 0; closed shadow root and hostile page tests pass; trigger within its size limit |
| M4 Voice, data control, hardening (T-069 to T-078) | R-022, R-025; NR-001 to NR-009, NR-117 to NR-119 | J5 end to end; "Delete everything" leaves nothing; all budgets measured; axe and keyboard sweeps pass; visual baselines reviewed; Lighthouse and the 240 s job run |
| M5 Release tooling and documents (T-079 to T-083) | R-030, R-035, NR-010, NR-016, NR-124 | Release check refuses every incomplete policy; builds without parts pass; drafts of policy and store texts exist |
| M6 Optional requirements and close (T-084 to T-087) | R-026 (Should), then R-027 (Could); full verification | Kept items pass; `docs/reports/implementation-report.md` complete with evidence and a list of checks not run |

**Order of work.** Ascending task ID, T-001 to T-087, as stated once in `specs/tasks.md`.

**Cut order.** R-027, then R-026, then Gemini, then OpenAI-compatible endpoints. The PRD names "FR-26 and FR-27 first"; within that pair the lower priority goes first. R-026 starts only when every Must requirement is done. OpenAI or Anthropic, and Ollama, always stay. Details: end of `specs/tasks.md`.

## 3. Foundations checklist (M0)
- [ ] Repo scaffold, formatter, linter, typecheck, test runner configured per constitution (T-001, T-002).
- [ ] CI pipeline (from `templates/ci/github-actions-app.yml`) with required checks (T-007, T-015); table below.
- [ ] `pnpm dlx shadcn@4.24.1 init -b radix` (Tailwind v4, CSS variables) + Inter from `@fontsource-variable/inter` as `--font-sans` (T-010). `next/font` is N/A — no Next.js (ADR-0001).
- [ ] `design/tokens.json` → `:root`/`.dark` shadcn variables in `src/shared/styles/tokens.extension.css`, and `:host` variables in px in `tokens.in-page.css` (build script, checked in CI) (T-003, T-004). `app/globals.css` is N/A — no Next.js.
- [ ] DS primitives with tests and gallery states: Button, Badge, Alert, Skeleton (T-010); Input, Textarea, Label, Field, RadioGroup, Checkbox, Select (T-011); Tabs, Accordion, AlertDialog (T-012). Visual snapshots of all of them are taken in T-077.
- [ ] Env config validation; `.env.example` (T-005). Build mode and parts are validated by a schema; no variable is required.
- [ ] Error handling, logging, health endpoints: typed errors and texts (T-008, T-009); logger and `worker.health` (T-019, first task group of M1). An HTTP health endpoint is N/A — no server.
- [ ] Secret scan + dependency audit in CI (T-007).
- [ ] Manifest and content security policy equal to the approved snapshot (T-006).
- [ ] Mock provider server and a harness that loads the unpacked extension in both browsers without network access (T-013, T-014).
- [ ] Auth skeleton: N/A — Luddy has no accounts (architecture §4). Its counterpart, the consent and sender gate, is T-019.

**CI jobs**

Every job first runs `pnpm install --frozen-lockfile`. Jobs that drive a browser then run `pnpm browsers:install`. Each script below builds what it needs (constitution §2), so a clean runner always has an extension to load.

| Workflow | Job | Steps after installing |
|---|---|---|
| `ci.yml`, every pull request | `quality` | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm tokens:check`, `pnpm test:coverage`, `pnpm size`, `pnpm check:manifest` |
| | `security` | Checkout with full history, then `pnpm secrets:scan`, `pnpm audit:deps` |
| | `e2e` | `pnpm test:e2e`, which includes the axe tests |
| | `e2e-116` | `pnpm test:e2e:116` |
| | `visual` | `pnpm test:visual` |
| | `performance` | `pnpm test:perf` |
| | `lighthouse` | `pnpm test:lighthouse` |
| `nightly.yml`, daily and by hand | `long-job` | `pnpm test:e2e:nightly`: a full 240 s research job in both browsers |

Actions are pinned to commit SHAs, permissions are `contents: read`, and no job has a secret or a provider key. No workflow publishes or packages a release.

## 4. Data & migrations
- Schema: `src/shared/storage/records.ts` (Zod), stores as in architecture §6. No server database, so the usual migration tool is N/A.
- Every record has `schemaVersion`. A reader upgrades older records in memory and writes the new form on the next save. Migrations only add fields, so that the previous release can still read the data after a rollback.
- An unreadable record is reported, never replaced. Unreadable consent counts as no consent.
- Seed data: `pnpm dev` starts with synthetic posts and the OpenAI adapter pointed at the mock (RS-24). `tests/e2e/support/setup.ts` prepares an extension in a chosen state.
- Rollback: a release is replaced by the earlier code under a higher version number (architecture §9). User data stays on the device.

## 5. API contract
There is no HTTP API. Luddy has three contracts, each written before its users:

| Contract | Location | Written in | Rules |
|---|---|---|---|
| Internal messages, jobs, events, errors | `src/shared/messaging/contracts.ts`, `errors.ts` | T-008 | Zod schemas are the source; TypeScript types are inferred. Strict, `v: 1`, length limits. Architecture §7.1 plus RS-02, RS-16 and RS-22. A change needs its test changed first |
| Provider interface | `src/features/providers/domain/provider.ts`, `errors.ts` | T-022 | `ModelProvider` as in architecture §7.3. Request and answer schemas sit beside each adapter in `src/features/providers/infrastructure/`. `tests/contract/suite.ts` is run by all |
| Search services | `src/features/research/infrastructure/search-services.ts`; `EvidenceSource` in `src/features/research/domain/` | T-045, T-048 | A service is one adapter plus a description. The list may be empty |

`tests/mock-provider/formats/*` is written from the documentation cited in architecture §13. No real provider has been called, so the mocks can be wrong in the same way as the adapters. The first live check needs the project owner's approval.

## 6. Test strategy
| Layer | Tool and place | Covers |
|---|---|---|
| Unit | Vitest, beside the code | Domain rules, gate, vault, budget, components by role and label |
| Contract | Vitest, `tests/contract`, mock over loopback | Five providers and the search routes: success, errors, slow, broken, endless, cancel |
| Injection | Vitest, `tests/injection` | ≥ 30 hostile cases through the real worker code |
| Adapter | Vitest for finding and reading; Playwright for insertion | All fixture pages in `tests/fixtures/linkedin/v1` |
| End to end | Playwright with the unpacked extension, Chromium and Chrome 116 | Journeys below, consent, deletion, hostile page, production build |
| Accessibility, visual, performance | Playwright and axe, screenshots, `PerformanceObserver`, Lighthouse | Every screen state; budgets in the constitution |

**Journeys**

| Journey | End-to-end specs |
|---|---|
| J1 | `slice.spec.ts`, `side-panel.spec.ts`, `in-page.spec.ts`, `card-insert.spec.ts` |
| J2 | `side-panel.spec.ts`, `card-reply.spec.ts`, `in-page.spec.ts` |
| J3 | `research.spec.ts`, `card-panel.spec.ts`, `build-parts.spec.ts` |
| J4 | `slice.spec.ts`, `errors.spec.ts`, `card-sync.spec.ts`, `privacy-data.spec.ts` |
| J5 | `voice.spec.ts` |

- **Fixtures and factories.** Small builders make posts, comments, answers and records. Fixture pages are synthetic and versioned. No real post, name, logo or key.
- **Offline.** In Vitest, `fetch` throws except on loopback. In the browser, only the page host and the provider hosts resolve, all to local servers. Every test compares the request log with what it expects and checks that no page control was activated.
- **Time.** Fake timers in unit tests; shortened limits in the `e2e` build. Only the nightly test waits for real.
- **Not automated.** `specs/requirements.md`, "Checks not run by the automated suite", names each check and who runs it. They are reported as not run.

## 7. Risks & spikes
| Risk / unknown | Spike task | Timebox |
|---|---|---|
| The extension worker's `fetch` may not accept the test certificate for provider hosts, or Chrome 116 may behave differently | T-014 | 1 hour, fallback written in the task |
| WXT, ESLint, Vitest, size-limit and the shadcn CLI have not been run together (ADR-0001) | T-001, T-010 | ½ day |
| Lighthouse on `chrome-extension:` pages has not been run | T-075 | ½ hour, fallback in architecture §8 |
| Insertion into an editor that behaves like LinkedIn's | T-058 | ½ day; Copy is the fallback. The real editor stays unknown until C1 |
| Production build has no granted hosts, so its closed root may have to be tested on a plain page. The hostile content script runs on the `e2e` build and is not affected | T-068 | 1 hour, fallback in the task |
| Ollama's "too long" answer and `truncate` are known from source only | None: no Ollama on this machine | QA check on a real server |
| Fixtures may not resemble LinkedIn (C1) | None: LinkedIn may not be contacted | In-page mode stays out of releases until the owner has calibrated it |
| R1, R6, Q7, Q8, S1 | None: owner decisions | Release check fails closed; synthetic text only |
| 26 Must requirements in one cycle | Milestones end in a usable product; cut order in §2 | – |
