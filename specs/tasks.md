# Tasks — Luddy

Ordered by dependency. Each task meets the Definition of Ready (`standards/definition-of-done.md`). `[P]` = can run in parallel (no shared files with other `[P]` tasks in the same wave).

Status legend: `todo` · `in-progress` · `review` · `done` · `blocked`

**How to use this file**
- **Execution order: ascending task ID, T-001 to T-087.** This one order satisfies every dependency and every milestone. The only permitted departure: tasks of the same milestone and the same wave that are all marked `[P]` may run at the same time once their dependencies are done. Waves serve only to find such tasks; they are not an order of work.
- A cut task counts as a met dependency (see "Cut order").
- Each entry in "Task detail" can be read alone. Quoted IDs: `R-`, `NR-`, `AC-` and `RS-` are in `specs/requirements.md`; `DL` and `E` codes and screens are in `docs/design/ux-spec.md`; components and tokens in `docs/design/design-system.md`.
- Size: S is up to half a day, M is up to one day. A task that turns out larger is split before it goes on.
- "Files / area" is a limit. Unit tests sit beside the code as `*.test.ts(x)`. A task may also edit its own text file in `src/shared/i18n/en/`, if listed, and must not edit `package.json` after the scaffold.
- Every task ends with `pnpm verify:quick` green, its RED and GREEN runs recorded, and its status changed here. Exception: T-001 to T-003 come before the lint, token or contrast scripts exist. They run each part of `verify:quick` that exists by then and report the others as not run; from T-004 on the whole command must pass.
- No task contacts linkedin.com or a real provider, uses a real key, or writes an approval into `release/policy.json`.

| ID | Task | Req | Depends on | Files / area | Size | Parallel | Status |
|---|---|---|---|---|---|---|---|
| T-001 | Scaffold the project and every command | NR-013, NR-123 | — | `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.json`, `wxt.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.editorconfig`, `src/entrypoints/background.ts`, `src/shared/lib` | M |  | done |
| T-002 | ESLint with the architecture's boundaries | R-008, NR-012, NR-015, NR-105, NR-115, NR-126 | T-001 | `eslint.config.js`, `tests/lint` | M | [P] | done |
| T-003 | Token build: two CSS outputs | NR-004, NR-010 | T-001 | `scripts/build-tokens.mjs`, `scripts/build-tokens.test.ts`, `src/shared/styles` | M | [P] | done |
| T-004 | Contrast check in CI | NR-004 | T-003 | `scripts/check-contrast.mjs`, `scripts/check-contrast.test.ts` | S | [P] | done |
| T-005 | Build parts, limits and environment validation | R-030, NR-013 | T-001 | `src/shared/config`, `.env.example`, `wxt.config.ts` | S | [P] | done |
| T-006 | Manifest, content security policy and snapshot check | NR-010, NR-014, NR-108, NR-115, NR-122 | T-005 | `wxt.config.ts`, `scripts/check-manifest.mjs`, `scripts/check-manifest.test.ts`, `scripts/manifest.snapshot.json`, `public` | S | [P] | done |
| T-007 | CI: quality and security jobs | NR-013, NR-123 | T-001, T-002, T-004, T-006 | `.github/workflows/ci.yml`, `.github/dependabot.yml`, `scripts/install-gitleaks.mjs`, `.size-limit.json` | S | [P] | done |
| T-008 | Message, job and error contracts | R-014, R-027, NR-102, NR-103 | T-001 | `src/shared/messaging/contracts.ts`, `src/shared/messaging/errors.ts`, `src/shared/messaging/contracts.test.ts`, `src/shared/messaging/types.test.ts` | M | [P] | done |
| T-009 | Text resources and the button label rule | R-023, NR-004, NR-015 | T-001 | `src/shared/i18n`, `public/_locales` | S | [P] | done |
| T-010 | Design system base: shadcn init, Button, Badge, Alert, Skeleton | NR-004 | T-003, T-002 | `components.json`, `src/shared/ui/button.tsx`, `src/shared/ui/badge.tsx`, `src/shared/ui/alert.tsx`, `src/shared/ui/skeleton.tsx`, `src/shared/ui/basic.test.tsx`, `src/shared/lib/cn.ts`, `tests/gallery` | M | [P] | done |
| T-011 | Design system forms: Input, Textarea, Label, Field, RadioGroup, Checkbox, Select | R-019, R-022, NR-004 | T-010 | `src/shared/ui/input.tsx`, `src/shared/ui/textarea.tsx`, `src/shared/ui/label.tsx`, `src/shared/ui/field.tsx`, `src/shared/ui/radio-group.tsx`, `src/shared/ui/checkbox.tsx`, `src/shared/ui/select.tsx`, `src/shared/ui/forms.test.tsx` | M | [P] | done |
| T-012 | Design system structure: Tabs, Accordion ledger, AlertDialog | R-004, R-025, NR-004 | T-010 | `src/shared/ui/tabs.tsx`, `src/shared/ui/accordion.tsx`, `src/shared/ui/alert-dialog.tsx`, `src/shared/ui/structure.test.tsx` | S | [P] | done |
| T-013 | Mock provider server with scenarios and request log | NR-008, NR-013 | T-008 | `tests/mock-provider` | M | [P] | done |
| T-014 | End-to-end harness that loads the unpacked extension | R-008, NR-008, NR-013, NR-014 | T-013, T-006 | `playwright.config.ts`, `scripts/install-browsers.mjs`, `tests/e2e/support`, `tests/e2e/smoke.spec.ts`, `tests/fixtures/linkedin/server.ts` | M | [P] | done |
| T-015 | CI: end-to-end, performance and nightly workflows | NR-002, NR-003, NR-004, NR-014 | T-007, T-014 | `.github/workflows/ci.yml`, `.github/workflows/nightly.yml` | S | [P] | done |
| T-016 | IndexedDB and state repositories | R-016, R-017, R-019, R-025, NR-107, NR-126 | T-008, T-005 | `src/shared/storage/database.ts`, `src/shared/storage/records.ts`, `src/shared/storage/state-repository.ts`, `src/shared/storage/state-repository.test.ts` | M | [P] | done |
| T-017 | Vault for keys and voice | R-019, R-022, NR-006, NR-116, NR-117 | T-016 | `src/shared/storage/vault.ts`, `src/shared/storage/vault.test.ts` | M | [P] | done |
| T-018 | Session store: workspaces, intents, diagnostics | R-033, NR-009, NR-119 | T-008, T-005 | `src/shared/storage/session-store.ts`, `src/shared/storage/session-store.test.ts` | S | [P] | done |
| T-019 | Message gate, worker shell and change signal | R-032, R-034, NR-101, NR-102, NR-103, NR-107 | T-016, T-018, T-002 | `src/entrypoints/background.ts`, `src/shared/messaging/gate.ts`, `src/shared/messaging/gate.test.ts`, `src/shared/messaging/client.ts`, `src/shared/messaging/broadcast.ts`, `src/shared/lib/logger.ts`, `src/features/consent/worker.ts`, `src/features/mode/worker.ts`, `src/features/providers/worker.ts`, `src/features/drafting/worker.ts`, `src/features/research/worker.ts`, `src/features/panel/worker.ts`, `src/features/voice/worker.ts`, `src/features/usage/worker.ts`, `src/features/privacy-data/worker.ts`, `src/features/in-page/worker.ts`, `src/shared/messaging/worker-events.ts` | M | [P] | done |
| T-020 | Guarded fetch and stream readers | NR-008, NR-109, NR-116, NR-121 | T-008, T-005 | `src/shared/net` | M | [P] | done |
| T-021 | Job runner: port, heartbeat, limits, cancel | R-023, NR-003, NR-121 | T-019 | `src/shared/messaging/jobs.ts`, `src/shared/messaging/jobs.test.ts`, `src/shared/messaging/use-job.ts`, `src/shared/messaging/use-job.test.ts` | M | [P] | done |
| T-022 | Provider interface, contract suite and OpenAI adapter | R-019, R-023, R-031, NR-110, NR-120, NR-121 | T-020, T-013 | `src/features/providers/domain/provider.ts`, `src/features/providers/domain/errors.ts`, `src/features/providers/infrastructure`, `tests/contract/suite.ts`, `tests/contract/openai.test.ts` | M | [P] | done |
| T-023 | Destination rules for all setups | R-020, NR-109, NR-127 | T-008, T-005, T-009 | `src/features/providers/domain/destination.ts`, `src/features/providers/domain/destination.test.ts`, `src/shared/i18n/en/destination.ts` | S | [P] | done |
| T-024 | DestinationLine and SourceText | R-018, R-020, R-024, R-031, NR-004 | T-023, T-011 | `src/shared/ui/destination-line.tsx`, `src/shared/ui/source-text.tsx`, `src/shared/ui/source-compositions.test.tsx` | S | [P] | done |
| T-025 | App page shell, step header and settings navigation | R-016, R-034, NR-004 | T-019, T-010, T-009 | `src/entrypoints/app`, `src/shared/ui/step-header.tsx`, `src/shared/ui/settings-nav.tsx`, `src/shared/ui/page-layout.tsx`, `src/shared/messaging/use-state.ts`, `src/shared/i18n/en/common.ts` | M | [P] | done |
| T-026 | Consent: OB1 and the consent record | R-016, R-025, R-034, NR-107 | T-025 | `src/features/consent`, `src/shared/i18n/en/onboarding.ts`, `public/privacy-draft.html` | M | [P] | done |
| T-027 | Mode choice: OB2 with the side-panel-only path | R-017, R-030 | T-026 | `src/features/mode`, `src/shared/i18n/en/mode.ts` | M | [P] | done |
| T-028 | Connect an AI: OB3 with OpenAI | R-019, R-020, NR-006, NR-102 | T-027, T-017, T-022, T-024, T-021 | `src/features/providers/ui/connect-provider.tsx`, `src/features/providers/ui/provider-form.tsx`, `src/features/providers/ui/connect-provider.test.tsx`, `src/features/providers/application`, `src/features/providers/worker.ts`, `src/shared/i18n/en/providers.ts` | M | [P] | done |
| T-029 | Side panel shell and setup-needed states | R-024, R-033, R-034, NR-004 | T-025, T-012 | `src/entrypoints/sidepanel`, `src/features/panel`, `src/shared/i18n/en/panel.ts` | M | [P] | done |
| T-030 | Drafting rules: prompt, schema, cleaning, gaps | R-004, R-005, NR-110, NR-111 | T-008, T-005 | `src/features/drafting/domain` | M | [P] | done |
| T-031 | Drafting jobs in the worker | R-004, R-023, R-033, NR-110 | T-030, T-028, T-018 | `src/features/drafting/application`, `src/features/drafting/worker.ts` | S | [P] | todo |
| T-032 | SP1: paste, draft, copy | R-004, R-009, R-018, R-023 | T-031, T-029, T-024, T-012 | `src/features/drafting/ui/draft-tab.tsx`, `src/features/drafting/ui/draft-tab.test.tsx`, `src/shared/ui/draft-ledger.tsx`, `src/shared/ui/draft-ledger.test.tsx`, `src/shared/ui/request-error.tsx`, `src/shared/i18n/en/drafting.ts` | M | [P] | todo |
| T-033 | OB4 finish view | R-034 | T-028 | `src/features/voice/ui/finish-setup.tsx`, `src/features/voice/ui/finish-setup.test.tsx`, `src/shared/i18n/en/finish.ts` | S | [P] | todo |
| T-034 | Vertical slice end to end | R-004, R-009, R-016, R-017, R-018, R-034, NR-013 | T-032, T-033, T-014 | `tests/e2e/slice.spec.ts`, `tests/e2e/support/setup.ts`, `scripts/dev.mjs` | S | [P] | todo |
| T-035 | Anthropic adapter | R-019, NR-110, NR-121 | T-022 | `src/features/providers/infrastructure/anthropic.ts`, `tests/contract/anthropic.test.ts`, `tests/mock-provider/formats/anthropic.ts` | S | [P] | todo |
| T-036 | Gemini adapter (mocks only) | R-019, R-030, NR-120, NR-121 | T-022 | `src/features/providers/infrastructure/gemini.ts`, `tests/contract/gemini.test.ts`, `tests/mock-provider/formats/gemini.ts` | S | [P] | todo |
| T-037 | Ollama adapter and cloud model detection | R-019, R-020, R-021, R-031, NR-127, NR-128 | T-022 | `src/features/providers/infrastructure/ollama.ts`, `src/features/providers/infrastructure/ollama-model-facts.ts`, `tests/contract/ollama.test.ts`, `tests/mock-provider/formats/ollama.ts` | M | [P] | todo |
| T-038 | OpenAI-compatible adapter and Ollama check | R-019, R-020, NR-116, NR-127 | T-022 | `src/features/providers/infrastructure/compatible.ts`, `src/features/providers/infrastructure/ollama-probe.ts`, `tests/contract/compatible.test.ts`, `tests/mock-provider/formats/compatible.ts` | M | [P] | todo |
| T-039 | Text budget and what is left out | R-018, R-031, NR-128 | T-030, T-023 | `src/shared/lib/text-budget.ts`, `src/shared/lib/text-budget.test.ts` | S | [P] | todo |
| T-040 | Setup for Ollama, custom endpoint, Anthropic and Gemini | R-019, R-021, R-030, R-031 | T-028, T-035, T-036, T-037, T-038 | `src/features/providers/ui/provider-form.tsx`, `src/features/providers/ui/provider-fields.ts`, `src/features/providers/ui/ollama-help.tsx`, `src/features/providers/ui/provider-setup.test.tsx`, `src/features/providers/application/connect.ts`, `src/shared/ui/command-block.tsx`, `src/shared/i18n/en/providers.ts` | M | [P] | todo |
| T-041 | ST1: list, switch and remove providers | R-019, R-020, R-025 | T-040 | `src/features/providers/ui/provider-settings.tsx`, `src/features/providers/ui/provider-settings.test.tsx`, `src/features/providers/application/manage.ts`, `src/features/providers/worker.ts`, `src/shared/i18n/en/provider-settings.ts` | M | [P] | todo |
| T-042 | Right-click "Use selection in Luddy", and opening the panel or setup from the page | R-018, R-024, R-031, R-034, NR-107 | T-029, T-032, T-041 | `src/features/panel/selection.ts`, `src/features/panel/selection.test.ts`, `src/features/panel/worker.ts`, `src/features/panel/open-panel.ts`, `src/features/panel/open-panel.test.ts`, `src/features/panel/open-setup.ts`, `src/features/panel/open-setup.test.ts` | M | [P] | todo |
| T-043 | SP1: replies, partial text and remaining states | R-010, R-018, R-024, R-031, R-033 | T-042, T-039 | `src/features/drafting/ui/draft-tab.tsx`, `src/features/drafting/ui/kept-drafts.tsx`, `src/features/drafting/ui/draft-tab-states.test.tsx`, `src/features/drafting/application/draft-job.ts`, `src/shared/i18n/en/drafting.ts` | M | [P] | todo |
| T-044 | Draft actions: shorter, tone, undo, new drafts, gaps | R-005, R-006, R-023, NR-004 | T-043 | `src/shared/ui/draft-ledger.tsx`, `src/shared/ui/draft-actions.tsx`, `src/shared/ui/fill-in-notice.tsx`, `src/shared/ui/draft-actions.test.tsx`, `src/shared/ui/inline-question.tsx`, `src/shared/i18n/en/drafting.ts` | M | [P] | todo |
| T-045 | Research rules: claims, registry, verdicts | R-011, R-012, R-013, R-015, NR-112, NR-113 | T-008, T-005 | `src/features/research/domain` | M | [P] | todo |
| T-046 | Research job: summary and claims only | R-011, R-015, R-023 | T-045, T-031, T-039 | `src/features/research/application/claims-job.ts`, `src/features/research/application/claims-job.test.ts`, `src/features/research/worker.ts` | S | [P] | todo |
| T-047 | Native search for OpenAI and Anthropic | R-013, R-014, NR-110 | T-035, T-045 | `src/features/research/infrastructure/native-search.ts`, `tests/contract/native-search.test.ts`, `tests/mock-provider/formats/openai.ts`, `tests/mock-provider/formats/anthropic.ts` | M | [P] | todo |
| T-048 | Search service list and Tavily adapter (mocks only) | R-014, R-029, R-030, NR-110 | T-022, T-045 | `src/features/research/infrastructure/search-services.ts`, `src/features/research/infrastructure/tavily.ts`, `tests/contract/search-service.test.ts`, `tests/mock-provider/formats/tavily.ts` | M | [P] | todo |
| T-049 | Research job with search | R-011, R-012, R-014, R-023, NR-003, NR-107 | T-046, T-047, T-048 | `src/features/research/application/search-job.ts`, `src/features/research/application/search-job.test.ts`, `src/features/research/application/check-claim.ts`, `src/features/research/worker.ts` | M | [P] | todo |
| T-050 | ST2: search source settings | R-014, R-029, R-030 | T-041, T-048 | `src/features/research/ui/search-settings.tsx`, `src/features/research/ui/search-settings.test.tsx`, `src/features/research/application/search-settings.ts`, `src/features/research/worker.ts`, `src/shared/i18n/en/search.ts` | M |  | todo |
| T-051 | SP2: layout, claims only and opinions | R-011, R-013, R-015, R-030, NR-004 | T-046, T-042 | `src/features/research/ui/research-tab.tsx`, `src/features/research/ui/research-tab.test.tsx`, `src/shared/ui/verdict-entry.tsx`, `src/shared/ui/source-list.tsx`, `src/shared/ui/evidence.test.tsx`, `src/shared/i18n/en/research.ts` | M | [P] | todo |
| T-052 | SP2: notice, progress, verdicts, partial | R-011, R-012, R-014, R-023, R-031 | T-051, T-049, T-050 | `src/features/research/ui/research-tab.tsx`, `src/features/research/ui/search-notice.tsx`, `src/features/research/ui/research-results.tsx`, `src/features/research/ui/research-states.test.tsx`, `src/shared/i18n/en/research.ts` | M | [P] | todo |
| T-053 | Injection test set | R-005, NR-007, NR-111, NR-112 | T-049, T-031 | `tests/injection` | M | [P] | todo |
| T-054 | End to end: J1 to J5 in side-panel-only mode | R-008, R-010, R-012, R-015, R-018, R-020, R-023, R-029, R-030, NR-008, NR-009, NR-011, NR-114 | T-052, T-044, T-034 | `tests/e2e/side-panel.spec.ts`, `tests/e2e/research.spec.ts`, `tests/e2e/errors.spec.ts` | M | [P] | todo |
| T-055 | Synthetic LinkedIn fixtures v1 with spies | R-008, NR-012, NR-013, NR-105 | T-014 | `tests/fixtures/linkedin/v1`, `tests/fixtures/linkedin/server.ts`, `tests/fixtures/linkedin/fixtures.test.ts` | M | [P] | todo |
| T-056 | Page adapter: classify pages and find posts | R-001, R-002, R-024, NR-012, NR-106 | T-055, T-002 | `src/features/in-page/domain`, `src/features/in-page/infrastructure/linkedin/classify.ts`, `src/features/in-page/infrastructure/linkedin/find-posts.ts`, `src/features/in-page/infrastructure/linkedin/signals.ts`, `src/features/in-page/infrastructure/linkedin/find-posts.test.ts` | M | [P] | todo |
| T-057 | Page adapter: read a post and its thread | R-002, R-003, R-010, NR-009, NR-125 | T-056 | `src/features/in-page/infrastructure/linkedin/read-post.ts`, `src/features/in-page/infrastructure/linkedin/reply-target.ts`, `src/features/in-page/infrastructure/linkedin/read-post.test.ts` | M | [P] | todo |
| T-058 | Page adapter: find the box and insert | R-007, R-008, R-009, NR-015, NR-105 | T-056 | `src/features/in-page/infrastructure/linkedin/composer.ts`, `src/features/in-page/infrastructure/linkedin/composer.test.ts`, `tests/e2e/insert.spec.ts` | M | [P] | todo |
| T-059 | Luddy trigger in the page | R-001, R-002, NR-001, NR-004, NR-104 | T-056, T-019, T-009 | `src/entrypoints/trigger.ts`, `src/features/in-page/ui/trigger`, `src/shared/i18n/en/in-page.ts` | M | [P] | todo |
| T-060 | Turn in-page mode on and off | R-016, R-017, R-032, NR-107, NR-126 | T-059, T-027 | `src/features/mode/application/in-page-registration.ts`, `src/features/mode/application/in-page-registration.test.ts`, `src/features/mode/worker.ts`, `src/features/mode/ui/mode-settings.tsx`, `src/features/mode/ui/mode-settings.test.tsx`, `src/shared/i18n/en/mode.ts` | M | [P] | todo |
| T-061 | Card frame, isolation and style | R-028, NR-002, NR-004, NR-015, NR-104 | T-059, T-012, T-024, T-034 | `src/entrypoints/card.tsx`, `src/entrypoints/font.ts`, `src/features/in-page/ui/card`, `src/features/in-page/ui/mount.ts`, `src/features/in-page/worker.ts`, `tests/e2e/card-frame.spec.ts` | M | [P] | todo |
| T-062 | Card: read, draft, edit | R-002, R-003, R-004, R-006, R-020, R-023, R-028 | T-061, T-057, T-044 | `src/features/in-page/ui/card/draft-flow.tsx`, `src/features/in-page/ui/card/draft-flow.test.tsx`, `src/features/in-page/ui/card/notices.tsx`, `src/features/in-page/application/view-state.ts`, `src/shared/i18n/en/in-page.ts`, `src/features/in-page/worker.ts` | M | [P] | todo |
| T-063 | Card: insert, copy and their questions | R-005, R-007, R-009, R-028 | T-062, T-058 | `src/features/in-page/ui/card/insert-flow.tsx`, `src/features/in-page/ui/card/insert-flow.test.tsx`, `src/shared/ui/draft-actions.tsx`, `tests/e2e/card-insert.spec.ts` | M | [P] | todo |
| T-064 | Card: replies | R-010, R-028 | T-062 | `src/features/in-page/ui/card/reply-target.tsx`, `src/features/in-page/ui/card/reply-target.test.tsx`, `tests/e2e/card-reply.spec.ts` | S | [P] | todo |
| T-065 | Card: settings changes, errors and page changes | R-020, R-023, R-024, R-028, R-031, R-032 | T-063, T-060, T-041 | `src/features/in-page/ui/card/sync.ts`, `src/features/in-page/ui/card/card-errors.tsx`, `src/features/in-page/ui/card/sync.test.ts`, `src/features/in-page/ui/trigger/route-watch.ts`, `tests/e2e/card-sync.spec.ts` | M |  | todo |
| T-066 | From the card to the side panel | R-011, R-017, R-024, R-028, R-032, R-033 | T-065, T-052 | `src/features/in-page/ui/card/research-action.tsx`, `src/features/in-page/worker.ts`, `src/features/drafting/ui/kept-drafts.tsx`, `src/features/panel/page-state.ts`, `tests/e2e/card-panel.spec.ts` | M | [P] | todo |
| T-067 | End to end: J1 and J2 in the page | R-001, R-002, R-007, R-008, R-010, R-024, R-028, NR-009, NR-105, NR-106, NR-125 | T-066, T-064 | `tests/e2e/in-page.spec.ts`, `tests/e2e/in-page-safety.spec.ts` | M | [P] | todo |
| T-068 | Production build and hostile page tests | R-002, NR-102, NR-104, NR-108, NR-126 | T-067 | `tests/e2e/production.spec.ts`, `tests/e2e/hostile-page.spec.ts`, `tests/e2e/support/hostile-extension` | M | [P] | todo |
| T-069 | Your voice: ST3 | R-022, NR-004, NR-117 | T-017, T-025, T-011 | `src/features/voice/domain`, `src/features/voice/application`, `src/features/voice/worker.ts`, `src/features/voice/ui/voice-form.tsx`, `src/features/voice/ui/voice-settings.tsx`, `src/features/voice/ui/voice-settings.test.tsx`, `src/shared/i18n/en/voice.ts` | M | [P] | todo |
| T-070 | Use the voice in drafts and in OB4 | R-022, R-031, NR-110 | T-069, T-033, T-043, T-034 | `src/features/voice/ui/finish-setup.tsx`, `src/features/voice/ui/finish-setup.test.tsx`, `src/features/drafting/application/draft-job.ts`, `src/features/drafting/domain/voice-instructions.ts`, `src/features/drafting/domain/voice-instructions.test.ts`, `tests/e2e/voice.spec.ts` | S | [P] | todo |
| T-071 | Usage counts and activation flag | R-025, R-026, NR-009, NR-119 | T-031, T-049 | `src/features/usage/domain`, `src/features/usage/application`, `src/features/usage/worker.ts` | S | [P] | todo |
| T-072 | ST5: see and delete each item | R-016, R-025, NR-004, NR-118 | T-071, T-069, T-050, T-060 | `src/features/privacy-data/ui`, `src/features/privacy-data/application/delete-item.ts`, `src/features/privacy-data/application/delete-item.test.ts`, `src/features/privacy-data/worker.ts`, `src/shared/ui/data-row.tsx`, `src/shared/i18n/en/data.ts` | M | [P] | todo |
| T-073 | Delete everything | R-025, R-033, NR-117, NR-118 | T-072, T-065 | `src/features/privacy-data/application/delete-everything.ts`, `src/features/privacy-data/application/delete-everything.test.ts`, `src/features/privacy-data/ui/delete-everything.tsx`, `tests/e2e/privacy-data.spec.ts` | S | [P] | todo |
| T-074 | Performance budgets measured | NR-001, NR-002, NR-003 | T-067, T-071 | `.size-limit.json`, `tests/e2e/performance.spec.ts`, `.github/workflows/ci.yml` | M | [P] | todo |
| T-075 | Lighthouse and the nightly 240 s job | NR-002, NR-003, NR-004 | T-074, T-015 | `tests/lighthouse`, `tests/e2e/nightly.spec.ts`, `.github/workflows/ci.yml`, `.github/workflows/nightly.yml` | S | [P] | todo |
| T-076 | Accessibility sweep | R-006, R-028, NR-004 | T-073, T-070, T-066 | `tests/e2e/accessibility.spec.ts`, `tests/e2e/keyboard.spec.ts` | M | [P] | todo |
| T-077 | Visual regression set | R-028, NR-004 | T-076 | `tests/e2e/visual.spec.ts`, `tests/e2e/visual.spec.ts-snapshots`, `.github/workflows/ci.yml` | S |  | todo |
| T-078 | Security and privacy sweep | NR-005, NR-006, NR-009, NR-102, NR-115, NR-117, NR-119 | T-073, T-068, T-053 | `tests/e2e/markers.spec.ts`, `tests/security`, `docs/security` | M | [P] | todo |
| T-079 | Release policy check and packaging | R-030, R-035, NR-124 | T-006 | `scripts/check-release.mjs`, `scripts/check-release.test.ts`, `scripts/package-release.mjs`, `release` | M | [P] | todo |
| T-080 | End to end: builds with parts left out | R-015, R-017, R-030 | T-079, T-054, T-072 | `tests/e2e/build-parts.spec.ts` | S | [P] | todo |
| T-081 | Tools for the project owner and QA | R-024, NR-012 | T-067 | `scripts/sanitize-fixture.mjs`, `scripts/sanitize-fixture.test.ts`, `scripts/probe-context-menu` | S | [P] | todo |
| T-082 | Quality evaluation kit | NR-016 | T-030, T-045 | `tests/evaluation` | S | [P] | todo |
| T-083 | README, privacy policy draft and store material | R-016, NR-010, NR-011 | T-079, T-073 | `README.md`, `docs/release`, `CHANGELOG.md` | S | [P] | todo |
| T-084 | Usage summary preview and file (FR-26, Should) | R-026, NR-004, NR-006, NR-119 | T-072, T-034 | `src/features/usage/domain/summary.ts`, `src/features/usage/domain/summary.test.ts`, `src/features/usage/ui`, `tests/e2e/summary.spec.ts`, `src/shared/i18n/en/usage.ts`, `tests/e2e/summary.spec.ts-snapshots` | S | [P] | todo |
| T-085 | Draft from findings: worker rules (FR-27, Could) | R-027, NR-129 | T-049, T-031 | `src/features/research/application/findings-intent.ts`, `src/features/research/application/findings-intent.test.ts`, `src/features/drafting/application/findings-input.ts`, `src/features/research/worker.ts` | S | [P] | todo |
| T-086 | Draft from findings: screens (FR-27, Could) | R-027, NR-004 | T-085, T-052, T-066 | `src/features/research/ui/findings-picker.tsx`, `src/features/research/ui/findings-picker.test.tsx`, `src/features/research/ui/research-results.tsx`, `tests/e2e/findings.spec.ts`, `src/shared/i18n/en/findings.ts`, `tests/e2e/findings.spec.ts-snapshots` | S | [P] | todo |
| T-087 | Full verification and implementation report | NR-005, NR-013, NR-014, NR-123 | T-075, T-077, T-078, T-080, T-081, T-082, T-083 | `docs/reports/implementation-report.md` | S |  | todo |

## Design tokens by component
The "Tokens" line of a user-interface task names rows of this table. The names are paths in `design/tokens.json`; colour names exist in light and dark. In code, use the variables that the token build makes from them, never a raw value. `*` means every token below that path.

| Row | Tokens |
|---|---|
| Page and text | `background`, `foreground`, `muted-foreground`, `border`, `primary`, `font.family.sans`, `font.family.mono`, `font.size.*`, `font.weight.*`, `font.line-height.*`, `space.*`, `container.reading`, `breakpoint.*` |
| Button | `primary`, `primary-foreground`, `primary-hover`, `secondary`, `secondary-foreground`, `accent`, `accent-foreground`, `input`, `ring`, `destructive`, `destructive-foreground`, `destructive-hover`, `density.control-sm`, `density.control-md`, `density.control-lg`, `radius.md`, `border-width.focus`, `motion.duration.fast` |
| Badge | `input`, `foreground`, `radius.sm`, `font.size.sm` |
| Alert | `info`, `info-subtle`, `warning`, `warning-subtle`, `danger`, `danger-subtle`, `success`, `success-subtle`, `foreground`, `radius.md`, `font.size.sm` |
| Input and Textarea | `background`, `foreground`, `input`, `ring`, `danger`, `muted-foreground`, `density.control-md`, `radius.md`, `component.draft.min-height`, `component.draft.max-height` |
| Field and Label | `foreground`, `muted-foreground`, `danger`, `font.size.sm`, `font.weight.medium`, `space.2` |
| RadioGroup and Checkbox | `primary`, `primary-foreground`, `input`, `ring`, `accent`, `danger`, `radius.sm`, `radius.md` |
| Select | `popover`, `popover-foreground`, `accent`, `accent-foreground`, `input`, `ring`, `shadow.overlay`, `z.dropdown`, `radius.md` |
| Tabs | `primary`, `foreground`, `muted-foreground`, `border`, `ring`, `font.weight.semibold` |
| AlertDialog | `popover`, `popover-foreground`, `destructive`, `destructive-foreground`, `destructive-hover`, `shadow.overlay`, `z.overlay`, `z.modal`, `radius.lg` |
| Skeleton | `muted`, `motion.duration.pulse`, `radius.sm` |
| Draft ledger | `border`, `foreground`, `muted-foreground`, `primary`, `border-width.hairline`, `component.margin-column.width`, `component.margin-column.width-compact`, `component.draft.min-height`, `component.draft.max-height`, `font.size.base`, `font.size.sm`, `motion.duration.normal`, `motion.easing.out-expo` |
| Fill-in notice and inline question | `warning`, `warning-subtle`, `foreground`, `ring`, `radius.md`, `font.size.sm` |
| Destination line and text note | `foreground`, `muted-foreground`, `info`, `info-subtle`, `font.size.sm`, `space.2` |
| Claim entry and sources | `verdict-supported`, `verdict-disputed`, `verdict-mixed`, `verdict-insufficient`, `verdict-unverified`, `primary`, `muted-foreground`, `border`, `component.verdict-icon.size`, `component.margin-column.width`, `font.size.base`, `font.size.sm` |
| Luddy trigger | `component.trigger.height`, `component.trigger.mark`, `background`, `foreground`, `input`, `accent`, `primary`, `primary-foreground`, `ring`, `radius.full`, `border-width.focus` |
| Luddy card | `card`, `card-foreground`, `border`, `shadow.card`, `radius.lg`, `container.compact`, `container.regular`, `container.wide`, `z.base`, `motion.duration.normal`, `motion.easing.out-expo`, `space.4` |
| Step header and settings navigation | `foreground`, `muted-foreground`, `primary`, `sidebar`, `sidebar-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `font.size.sm`, `font.size.2xl`, `breakpoint.lg` |
| Data row | `foreground`, `muted-foreground`, `border`, `space.4`, `font.size.sm` |
| Command block | `muted`, `foreground`, `border`, `font.family.mono`, `font.size.sm`, `radius.md` |

## Task detail

## M0 — Foundations
Tasks T-001 to T-015.

### T-001 — Scaffold the project and every command
- Requirement: NR-013, NR-123
- Acceptance: All versions in ADR-0001 are pinned exactly and installed; every script is copied exactly from the block in constitution §2; install, format, typecheck, unit test and build pass; the build writes to `.output/production/chrome-mv3`.
- Tests first: `src/shared/lib/assert-never.test.ts`: throws for an unhandled value (proves the runner, types and coverage work)
- Design refs: N/A — no user interface
- Notes: Define all scripts now so that no later task edits `package.json`; scripts whose files come later may fail until then. pnpm settings: `minimumReleaseAge: 10080`, build scripts allowed only for packages that need them. `.prettierignore` leaves out docs, specs, standards, templates, workflow, `.claude`, `scripts/orchestrator.py` and generated files. Add `.output/`, `.wxt/`, `.tools/` to `.gitignore`. Vitest setup makes `fetch` throw for any host except loopback. Output folder per build mode: `.output/<mode>`.
- Depends on: nothing · Size M · Wave 1
- Done when: DoD checklist complete

### T-002 — ESLint with the architecture's boundaries
- Requirement: R-008, NR-012, NR-015, NR-105, NR-115, NR-126
- Acceptance: AC-008c. `pnpm lint` passes on the scaffold and fails on each bad sample.
- Tests first: `tests/lint/rules.test.ts` runs ESLint on small samples: LinkedIn selector outside the adapter folder; `fetch` outside `src/shared/net`; vault import outside the worker; `storage.local` or `storage.sync`; `click()`, `submit()`, `requestSubmit()`, `dispatchEvent` in `in-page`; `innerHTML`, `dangerouslySetInnerHTML`, `eval`; literal user text in JSX; React or `chrome` in a `domain` folder; `console`
- Design refs: N/A — no user interface
- Notes: typescript-eslint recommended-type-checked, jsx-a11y, react-hooks, no-unsanitized, `no-restricted-imports` and `no-restricted-syntax`. No rule may be disabled without a reason in a comment.
- Depends on: T-001 · Size M · Wave 2
- Done when: DoD checklist complete

### T-003 — Token build: two CSS outputs
- Requirement: NR-004, NR-010
- Acceptance: `pnpm tokens:build` writes `tokens.extension.css` (`:root`, `.dark`, `@theme inline`, rem) and `tokens.in-page.css` (`:host`, `:host([data-theme="dark"])`, px at 16 px). `pnpm tokens:check` fails when the committed output is stale.
- Tests first: all 47 semantic names exist in light and dark; no `rem` in the in-page file; `--tw-*` defaults present in the in-page file; invalid alias fails with its name
- Design refs: `design/tokens.json` is the only source; design-system header row "Token build" and §8; architecture §11 (`@property`)
- Tokens: none, because this task builds no visible part
- Notes: Also emit font, spacing, radius, shadow, motion, z and component tokens. Dark on extension pages follows the operating system. Do not edit `design/tokens.json`.
- Depends on: T-001 · Size M · Wave 2
- Done when: DoD checklist complete

### T-004 — Contrast check in CI
- Requirement: NR-004
- Acceptance: `pnpm tokens:check` recomputes the 93 pairs per theme and the 8 assumed host-page ratios and fails below 4.5:1 or 3:1.
- Tests first: known pair gives 18.05:1 within 0.01; a lowered value fails and names the pair and theme
- Design refs: design-system §2 tables, including tinted alert pairs
- Tokens: none, because this task builds no visible part
- Notes: OKLCH to sRGB to WCAG 2.x, as described in design-system §2. The list of pairs lives in the script.
- Depends on: T-003 · Size S · Wave 3
- Done when: DoD checklist complete

### T-005 — Build parts, limits and environment validation
- Requirement: R-030, NR-013
- Acceptance: The build mode (`dev`, `e2e`, `production`, and channel `beta` or `public`) and its parts (search services, Gemini, in-page) are validated by a Zod schema when the build starts; a wrong value stops the build with a clear message. All limits of architecture §7.2 and §7.4 are named constants in `limits.ts`. The privacy policy address is a build setting that may be empty outside releases (RS-28).
- Tests first: valid parts parse; unknown mode, unknown service and unknown key fail; limits equal the architecture table
- Design refs: N/A — no user interface
- Notes: Expose parts to code as compile-time constants, so excluded code is dropped from the package. `.env.example` has no required names. Without a channel all parts are on (RS-25) and `version_name` says "development build, not for release".
- Depends on: T-001 · Size S · Wave 2
- Done when: DoD checklist complete

### T-006 — Manifest, content security policy and snapshot check
- Requirement: NR-010, NR-014, NR-108, NR-115, NR-122
- Acceptance: Production manifest has exactly `storage`, `sidePanel`, `contextMenus`, `scripting`; the three optional host patterns of ADR-0004; minimum Chrome 116; the CSP of architecture §8; no content scripts, web-accessible resources or external connections. `pnpm check:manifest` fails on any difference. Command `_execute_action` is `Alt+Shift+L`.
- Tests first: extra permission, required host, changed CSP or a web-accessible resource each fail; the `e2e` build differs only by granted hosts
- Design refs: Luddy mark in design-system §6 for the package icons (16, 32, 48, 128 px)
- Tokens: none, because this task builds no visible part
- Notes: Declare all entry points now with minimal files where needed. The snapshot changes only through a new ADR.
- Depends on: T-005 · Size S · Wave 3
- Done when: DoD checklist complete

### T-007 — CI: quality and security jobs
- Requirement: NR-013, NR-123
- Acceptance: A pull request runs format, lint, typecheck, tokens check, coverage, build, size, manifest check, audit and secret scan. Actions are pinned to commit SHAs, permissions are read-only, Node is 24.
- Tests first: `pnpm secrets:scan` exits 0 on the repository; `.tools/gitleaks dir` exits 1 on a temporary folder with a made-up key; a wrong checksum stops the installation
- Design refs: N/A — no user interface
- Notes: Start from `templates/ci/github-actions-app.yml`. gitleaks 8.30.1 is downloaded into `.tools/` and its published SHA-256 is checked, so the same command runs locally and in CI. `.size-limit.json` holds every size budget of architecture §8. CI cannot run until the owner pushes to GitHub: report that as not run. The checkout needs `fetch-depth: 0`, because the scan reads the history.
- Depends on: T-001, T-002, T-004, T-006 · Size S · Wave 4
- Done when: DoD checklist complete

### T-008 — Message, job and error contracts
- Requirement: R-014, R-027, NR-102, NR-103
- Acceptance: Zod schemas for every message, job request, job event and response in architecture §7.1 plus RS-22; error codes E1 to E14 and the policy reasons of RS-16; strict, versioned (`v: 1`), with length limits.
- Tests first: each schema accepts a valid sample and rejects an unknown key, an oversized text and a wrong version; no page message has a URL, provider, model or prompt field; no response schema has a field that can carry a key; `claims-only` results cannot hold a verdict (type test)
- Design refs: N/A — no user interface
- Notes: **Written before any feature.** This file is the single internal contract. Types are inferred from the schemas. Include `panel.draft-from-findings`, so that cutting R-027 later is one deletion.
- Depends on: T-001 · Size M · Wave 2
- Done when: DoD checklist complete

### T-009 — Text resources and the button label rule
- Requirement: R-023, NR-004, NR-015
- Acceptance: `en.ts` joins one file per area in `src/shared/i18n/en/`: common, errors, destination, onboarding, mode, providers, provider-settings, finish, panel, drafting, research, search, in-page, voice, data, usage, findings. `errors` (E1 to E14, RS-16) and `common` are complete; the others exist and are filled by feature tasks. Dates and numbers go through `Intl` helpers.
- Tests first: every E-code has a message and a primary action; "(Provider)" is replaced; button labels obey RS-09 (at most 5 words, verb first, fixed exceptions); no exclamation marks; full date "12 March 2026" in en-GB
- Design refs: ux-spec §6.2 and §7; RS-02, RS-09, RS-16
- Tokens: none, because this task builds no visible part
- Notes: Labels of buttons live under a `buttons` key in each area file so that the rule can be tested. Later tasks edit only their own area file.
- Depends on: T-001 · Size S · Wave 2
- Done when: DoD checklist complete

### T-010 — Design system base: shadcn init, Button, Badge, Alert, Skeleton
- Requirement: NR-004
- Acceptance: Components have all variants, sizes and states of design-system §7 with the theme rules of §2; no raw colour, size or font value in code; a gallery page renders every state for axe and screenshots.
- Tests first: Button: loading keeps label and width and sets `aria-busy`, disabled sets `aria-disabled`, wraps instead of truncating; Alert: `role="status"` or `alert`; Skeleton is `aria-hidden` and static with reduced motion
- Design refs: design-system §2 (theme rules), §3, §4, §5, §7; tokens `primary`, `primary-hover`, `ring`, `destructive*`, `*-subtle`, `density.control-*`, `radius.*`
- Tokens: Button; Badge; Alert; Skeleton
- Notes: shadcn CLI 4.24.1, Radix base, `cssVariables: true`, base colour mauve, then replaced by our tokens. The CLI writes the chosen style name into `components.json`, which is the pin; repeat it in the implementation report. Do not edit the constitution. Inter from `@fontsource-variable/inter` on extension pages. Remove the half-opacity ring.
- Depends on: T-003, T-002 · Size M · Wave 3
- Done when: DoD checklist complete

### T-011 — Design system forms: Input, Textarea, Label, Field, RadioGroup, Checkbox, Select
- Requirement: R-019, R-022, NR-004
- Acceptance: All variants and states of design-system §7, including `secret` input with Show and Hide, `draft` textarea growing from 96 to 240 px, and `choice` radio with no preselection.
- Tests first: secret input allows paste and hides by default; RadioGroup may have no value and Tab reaches the first item; Field links help and error with `aria-describedby`; textarea has `dir="auto"`; axe 0 serious or critical
- Design refs: design-system §7 Input, Textarea, Field, RadioGroup, Checkbox, Select; accessibility §3 and §6; tokens `input`, `background`, `component.draft.*`
- Tokens: Input and Textarea; Field and Label; RadioGroup and Checkbox; Select
- Notes: Select is for extension pages and the panel only. Checkbox is needed only by R-027 but is small.
- Depends on: T-010 · Size M · Wave 4
- Done when: DoD checklist complete

### T-012 — Design system structure: Tabs, Accordion ledger, AlertDialog
- Requirement: R-004, R-025, NR-004
- Acceptance: Tabs `underline` with manual activation; Accordion `ledger` with a two-line preview and a heading level prop; AlertDialog starts on Cancel.
- Tests first: arrow keys move tab focus without activating; opening one accordion row closes the other; Esc cancels the dialog and focus returns to the opener; dialog names the item to delete
- Design refs: design-system §1 (margin column), §5, §7; accessibility §3; tokens `component.margin-column.*`, `shadow.overlay`, `border-width.hairline`
- Tokens: Tabs; Draft ledger; AlertDialog
- Notes: No portal inside the page: AlertDialog is for extension pages only.
- Depends on: T-010 · Size S · Wave 4
- Done when: DoD checklist complete

### T-013 — Mock provider server with scenarios and request log
- Requirement: NR-008, NR-013
- Acceptance: A loopback server whose scenario is set per test: success, bad JSON, cut off, refusal, each error, slow first byte, never answers, broken stream, endless, over 2 MB, redirect. It logs method, path, headers without secrets, and body. OpenAI Responses format (streaming, structured output, `web_search`) works; files for the other formats exist as stubs.
- Tests first: each scenario answers as described; the log can be read and cleared; a closed connection is recorded with its time
- Design refs: N/A — no user interface
- Notes: Plain Node HTTP and HTTPS, no new dependency. One file per format under `tests/mock-provider/formats/`: openai, anthropic, gemini, compatible, ollama, tavily. A format task later edits only its own file.
- Depends on: T-008 · Size M · Wave 3
- Done when: DoD checklist complete

### T-014 — End-to-end harness that loads the unpacked extension
- Requirement: R-008, NR-008, NR-013, NR-014
- Acceptance: `pnpm test:e2e` builds the `e2e` and `production` modes and loads the unpacked extension with `launchPersistentContext` in headless Chromium; `pnpm test:e2e:116` does the same with Chrome for Testing 116.0.5845.96. `www.linkedin.com` and the provider hosts resolve to local servers; every other host fails.
- Tests first: smoke: the extension's worker is running and its ID is known; a request to an unlisted host fails; the shared fixtures fail a test on an unexpected request, a page error or a spy activation
- Design refs: N/A — no user interface
- Notes: First hour is a **spike**: self-signed certificate made with `openssl` at start-up in a temporary folder (never committed), `--host-resolver-rules`, `--ignore-certificate-errors`. Confirm that the extension worker's `fetch` accepts it in both browsers; if not, use the `e2e` build's provider origins on loopback HTTP and record it. Projects: `chromium`, `chrome-116`, `production-build`. Tags: `@a11y`, `@visual`, `@perf`, `@nightly`. The browser archive's size and SHA-256 are checked. Branded Chrome cannot load unpacked extensions from the command line, so it is not used.
- Depends on: T-013, T-006 · Size M · Wave 4
- Done when: DoD checklist complete

### T-015 — CI: end-to-end, performance and nightly workflows
- Requirement: NR-002, NR-003, NR-004, NR-014
- Acceptance: Pull requests run the `e2e`, `e2e-116`, `visual`, `performance` and `lighthouse` jobs of plan §3; each job installs dependencies and browsers and then calls one script, which builds what it needs. `nightly.yml` runs `pnpm test:e2e:nightly` on a schedule and by hand. Reports are uploaded on failure.
- Tests first: workflow files parse as YAML; every command they call exists in `package.json` (checked by a small test in this task)
- Design refs: N/A — no user interface
- Notes: RS-06. Lighthouse and nightly specs come in the hardening milestone; until their first tests exist, the `visual`, `performance` and nightly steps call their script with `--pass-with-no-tests` and the Lighthouse job is switched off with a comment; T-074, T-075 and T-077 remove these. Not run until the owner pushes.
- Depends on: T-007, T-014 · Size S · Wave 5
- Done when: DoD checklist complete

## M1 — Consent, storage, first provider and a working vertical slice
Tasks T-016 to T-034.

### T-016 — IndexedDB and state repositories
- Requirement: R-016, R-017, R-019, R-025, NR-107, NR-126
- Acceptance: Database `luddy` with stores `state` and `vault`; typed repositories for Settings, ProviderConfig, Consent, Activation and UsageCount (architecture §6). An unreadable record is reported as `unreadable`, never replaced by a default. A single list names every store and record kind.
- Tests first: round trip per record; unknown field or old schema version handled; damaged consent record means no consent; store list equals the database's real stores
- Design refs: N/A — no user interface
- Notes: fake-indexeddb in tests. No `storage.local` or `storage.sync`. Migrations only add fields. Counts older than 90 days are removed on write. Only worker code may import this folder.
- Depends on: T-008, T-005 · Size M · Wave 3
- Done when: DoD checklist complete

### T-017 — Vault for keys and voice
- Requirement: R-019, R-022, NR-006, NR-116, NR-117
- Acceptance: AES-GCM 256 with a non-extractable key; new 96-bit IV per write; record ID, allowed origin and key mode authenticated; session-only keys only in `storage.session`; reading a key requires the destination origin.
- Tests first: round trip; two writes have different IVs; changed ID, origin or mode fails to decrypt; wrong destination origin is refused; session key leaves nothing in IndexedDB; exporting the key fails; a damaged record is reported as damaged
- Design refs: N/A — no user interface
- Notes: ADR-0003, SR-16, SR-17. API: `putSecret`, `withSecret(id, origin, use)`, `describeSecret` (last four, mode, status), `deleteSecret`, `putVoice`, `getVoice`, `deleteVoice`. 100% coverage.
- Depends on: T-016 · Size M · Wave 4
- Done when: DoD checklist complete

### T-018 — Session store: workspaces, intents, diagnostics
- Requirement: R-033, NR-009, NR-119
- Acceptance: AC-033c. Workspace per browser tab in `storage.session`, at most 20; draft intents used once; last 50 diagnostic entries with allow-listed fields.
- Tests first: 21st workspace removes the oldest; edits are stored; discard removes one; a diagnostic entry cannot be given text (type test)
- Design refs: N/A — no user interface
- Notes: Workspace: source text and origin (`page`, `selection`, `pasted`), task, drafts with their edits and use flag, research result. Never written to disk.
- Depends on: T-008, T-005 · Size S · Wave 3
- Done when: DoD checklist complete

### T-019 — Message gate, worker shell and change signal
- Requirement: R-032, R-034, NR-101, NR-102, NR-103, NR-107
- Acceptance: One gate checks sender, schema, consent, mode and page limits before any handler (architecture §7.1, rules 1 to 6). `worker.health` answers. `state.changed` carries only version and type and goes out after every state write. `worker-events.ts` is a small typed channel inside the worker with three events: `extension.installed`, `job.finished` (kind, outcome, provider type) and `draft.used` (set ID, `insert` or `copy`).
- Tests first: table test: every message type against own page, panel, app page, other extension, sub-frame, wrong host and messaging path; 11th page job in a minute refused; no consent refuses; unknown key refused; broadcast has no other field; a subscriber registered at start-up receives each event; an event type cannot carry text (type test)
- Design refs: N/A — no user interface
- Notes: Creates an empty handler map per feature (`worker.ts`) and a `background.ts` that joins them, so later tasks edit only their own feature's file. Listeners are registered synchronously at start-up. The logger takes event, code, provider type, status and duration only. 100% coverage of the gate.
- Depends on: T-016, T-018, T-002 · Size M · Wave 4
- Done when: DoD checklist complete

### T-020 — Guarded fetch and stream readers
- Requirement: NR-008, NR-109, NR-116, NR-121
- Acceptance: `guardedFetch` allows HTTPS, or HTTP to exactly `localhost` or `127.0.0.1`; only the expected origin; no redirects, cookies or referrer; 2 MB limit; abortable. Readers for SSE and NDJSON.
- Tests first: table of hostile addresses (user info, fragment, `127.0.0.1.example.com`, `[::1]`, linkedin.com, other port); redirect refused; body over 2 MB stops; abort closes within 1 s; characters split across chunks survive; stream without an end is an error
- Design refs: N/A — no user interface
- Notes: eventsource-parser for SSE. The transport can be injected so that contract tests reach the mock. 100% coverage. This is the only place that calls `fetch`.
- Depends on: T-008, T-005 · Size M · Wave 3
- Done when: DoD checklist complete

### T-021 — Job runner: port, heartbeat, limits, cancel
- Requirement: R-023, NR-003, NR-121
- Acceptance: AC-023a and AC-023c at unit level. One job per tab and two in total; heartbeat every 20 s only while a job runs; one `AbortController` joins cancel, disconnect, consent, mode and time limit; `destinationId` compared before sending.
- Tests first: disconnect aborts; third job gets `busy`; no heartbeat when idle; changed destination gives `destination_changed` and no request; a closed port gives E9 in the hook; no retry anywhere (fake timers); `job.finished` published once per job with its outcome
- Design refs: N/A — no user interface
- Notes: `useJob` is the React hook for panel, app page and card: idle, running with step, done, error, cancelled. The runner publishes `job.finished` on the worker's event channel for every job, whatever its outcome.
- Depends on: T-019 · Size M · Wave 5
- Done when: DoD checklist complete

### T-022 — Provider interface, contract suite and OpenAI adapter
- Requirement: R-019, R-023, R-031, NR-110, NR-120, NR-121
- Acceptance: `ModelProvider` as in architecture §7.3 and a suite that any adapter can run (AC-019a). OpenAI passes it for drafting calls: `store: false`, JSON schema output, streaming, errors E1 to E10 and E14.
- Tests first: suite cases: success, schema output, bad JSON, cut off, refusal, every row of the error table, slow first byte, broken stream, endless, oversized, cancel, exactly one request; body has `store: false` and no tools
- Design refs: N/A — no user interface
- Notes: Creates stub files `anthropic.ts`, `gemini.ts`, `compatible.ts`, `ollama.ts` and a registry that skips stubs and excluded parts, so each later adapter edits only its own file. Raw provider text never leaves the adapter. Suggested model as in architecture §7.3.
- Depends on: T-020, T-013 · Size M · Wave 4
- Done when: DoD checklist complete

### T-023 — Destination rules for all setups
- Requirement: R-020, NR-109, NR-127
- Acceptance: AC-020a to AC-020c as a pure function: settings plus model facts plus build parts in, line key, text, icon and `destinationId` out. DL1 to DL7 and DL9 to DL13, with RS-05.
- Tests first: one test per line for drafts and research; loopback custom endpoint is never "on this device"; missing model fact gives DL12; any change of provider, model, endpoint or search source changes `destinationId`
- Design refs: ux-spec §6.3; RS-05; icons `Cloud`, `Laptop`, `CircleDashed`
- Tokens: none, because this task builds no visible part
- Notes: Names of search services come from the service description. 100% coverage.
- Depends on: T-008, T-005, T-009 · Size S · Wave 3
- Done when: DoD checklist complete

### T-024 — DestinationLine and SourceText
- Requirement: R-018, R-020, R-024, R-031, NR-004
- Acceptance: DestinationLine shows any line of `destination.ts` with "Change", announces a change politely and is never truncated. SourceText covers page, selection, pasted, empty, visible text only and too long, with the text note that cannot be dismissed (RS-08).
- Tests first: note present for selected, pasted and edited page text and absent for untouched page text; order is text, note, partial notice; the sending button can refer to line and note by ID; axe clean
- Design refs: design-system §7 `DestinationLine`, `SourceText`; ux-spec §6.3 and §6.4; type `sm`, tokens `foreground`, `info-subtle`
- Tokens: Destination line and text note; Alert; Input and Textarea
- Notes: Pure components: they receive data and callbacks only.
- Depends on: T-023, T-011 · Size S · Wave 5
- Done when: DoD checklist complete

### T-025 — App page shell, step header and settings navigation
- Requirement: R-016, R-034, NR-004
- Acceptance: Hash routes for OB1 to OB4 and ST1 to ST5, each showing a stub component from its feature folder; layouts for 320, 768, 1024 and 1440; skip link, unique titles, footer with the disclosure and privacy links; persistent storage requested.
- Tests first: each route renders its h1 and title; unknown route goes to the first unfinished step or ST1; `aria-current="page"`; the hook asks again after `state.changed`
- Design refs: ux-spec §4.1; design-system §4 (grid) and §7 `StepHeader`, `SettingsNav`; accessibility §4
- Tokens: Page and text; Step header and settings navigation
- Notes: Creates stubs in `src/features/<feature>/ui/` for every screen, so that later tasks never edit the shell.
- Depends on: T-019, T-010, T-009 · Size M · Wave 5
- Done when: DoD checklist complete

### T-026 — Consent: OB1 and the consent record
- Requirement: R-016, R-025, R-034, NR-107
- Acceptance: AC-016a to AC-016c and AC-034a: disclosure with all five points, agree and not now, stored version and time, declined state, return to the first unfinished step, OB1 opened once on install. **This task stores the install time:** on Chrome's `install` event the worker writes `Activation.installedAt` once and publishes `extension.installed`.
- Tests first: all five texts visible; decline stores nothing and the gate refuses; failed write keeps Luddy off and shows the message; a newer disclosure version asks again; update does not open OB1; axe clean; `installedAt` is written on install and not on an update or a Chrome update; a second install event does not change it; after the record was deleted it is not written again
- Design refs: ux-spec OB1; accessibility §4 OB1; type `display`, tokens `density.control-lg`, `component.margin-column`
- Tokens: Page and text; Step header and settings navigation; Button; Alert ; also `font.size.display-min`, `font.size.display-max`, `font.letter-spacing.display`, `component.margin-column.width`
- Notes: Both buttons same size, actions at the end of the content, not fixed. The disclosure component is reused by ST5. Worker handlers go in `src/features/consent/worker.ts`. The privacy policy link uses the build setting; while that is empty it opens a short packaged page, `public/privacy-draft.html`, that says the policy is a draft.
- Depends on: T-025 · Size M · Wave 6
- Done when: DoD checklist complete

### T-027 — Mode choice: OB2 with the side-panel-only path
- Requirement: R-017, R-030
- Acceptance: AC-017a, AC-017b and AC-017c: two equal choices with none selected; the permission request is made directly in the click; denied and partial states; a build without in-page mode shows one choice (RS-21).
- Tests first: Continue without a choice shows the message; side panel only stores the mode and requests nothing; `permissions.request` is called before any await; denial keeps the mode unset; one-choice build
- Design refs: ux-spec OB2; design-system RadioGroup `choice`; side by side from 768
- Tokens: Page and text; Step header and settings navigation; RadioGroup and Checkbox; Button; Alert
- Notes: Registering the in-page script comes with the in-page registration task; here in-page mode only stores the mode after access was given.
- Depends on: T-026 · Size M · Wave 7
- Done when: DoD checklist complete

### T-028 — Connect an AI: OB3 with OpenAI
- Requirement: R-019, R-020, NR-006, NR-102
- Acceptance: AC-019b for OpenAI: five choices from the registry, none selected; key, model and key storage; host access requested from the click; connection test with a short fixed message; success shows the destination line; "Skip for now".
- Tests first: empty key error at the field; E1 to E5 messages with their actions; E13 with "Allow access"; key never in any message back; switching choice keeps typed values; Cancel stops the test
- Design refs: ux-spec OB3; design-system Field, Input `secret`, Select; accessibility §6
- Tokens: Page and text; RadioGroup and Checkbox; Field and Label; Input and Textarea; Button; Alert; Destination line and text note
- Notes: The form is built from a per-provider field description, so that later provider tasks add descriptions, not forms. The Gemini notice text comes from ux-spec OB3. The connection test is a job of kind `connection-test` in the job runner, so it can be cancelled and publishes `job.finished` like any other job; ST1 and later provider tasks reuse it.
- Depends on: T-027, T-017, T-022, T-024, T-021 · Size M · Wave 8
- Done when: DoD checklist complete

### T-029 — Side panel shell and setup-needed states
- Requirement: R-024, R-033, R-034, NR-004
- Acceptance: AC-034b to AC-034d and AC-033b: header, tabs Draft and Research, Settings, SP3 in all states, opens from the toolbar and shortcut, follows the active browser tab.
- Tests first: each setup state shows its title and action; store failure shows the error state; finishing setup elsewhere switches without reload and announces; changing browser tab loads that tab's workspace
- Design refs: ux-spec SP1 layout, SP3; design-system Tabs `underline`; accessibility §4; widths 320, 400, 560
- Tokens: Page and text; Tabs; Button; Alert; Skeleton
- Notes: Tab contents are stubs `src/features/drafting/ui/draft-tab.tsx` and `src/features/research/ui/research-tab.tsx`, created here.
- Depends on: T-025, T-012 · Size M · Wave 6
- Done when: DoD checklist complete

### T-030 — Drafting rules: prompt, schema, cleaning, gaps
- Requirement: R-004, R-005, NR-110, NR-111
- Acceptance: AC-004b, AC-005a and AC-005d at unit level: prompt builder with untrusted text as labelled JSON data, answer schema (three angles, distinct, at most 1,250 characters), cleaning, gap detection (RS-19).
- Tests first: rules present in the instructions; hostile text stays inside the data part; duplicates and wrong counts rejected; invisible and direction-control characters removed; address becomes a gap; gaps found in Arabic and Chinese text; nested and very long brackets ignored
- Design refs: N/A — no user interface
- Notes: No React, no `chrome`. Also builds the shorten and tone prompts from the edited text. Voice is an optional input, filled in a later milestone.
- Depends on: T-008, T-005 · Size M · Wave 3
- Done when: DoD checklist complete

### T-031 — Drafting jobs in the worker
- Requirement: R-004, R-023, R-033, NR-110
- Acceptance: Draft and adjust jobs run through the job runner with the active provider, validate, store the set in the workspace and answer `workspace.*` and `draft.used` messages. On the first `draft.used` message for a set the worker sets the use flag and publishes the `draft.used` event; later ones for the same set publish nothing (RS-15).
- Tests first: valid answer stored; malformed answer gives E9 and one request; adjusting keeps the other drafts; insert then copy of one set publishes one event with `insert`; an unknown set ID is refused; no consent refuses
- Design refs: N/A — no user interface
- Notes: Tone and shorten use the text sent with the request, not the stored original.
- Depends on: T-030, T-028, T-018 · Size S · Wave 9
- Done when: DoD checklist complete

### T-032 — SP1: paste, draft, copy
- Requirement: R-004, R-009, R-018, R-023
- Acceptance: AC-004a, AC-009a, AC-009c, AC-018c: paste text, see note and destination, draft, cancel, three rows, edit, copy. E-codes shown with their action.
- Tests first: loading rows carry the real labels; Cancel gets focus; results heading gets focus only if focus was on Cancel; Copy is primary and there is no Insert; "Copied" for 4 s; empty text error; error keeps the text
- Design refs: ux-spec SP1 Empty, Ready, Loading, Drafts, Error; design-system `DraftLedger`; accessibility §3 "Focus when content changes"
- Tokens: Draft ledger; Destination line and text note; Input and Textarea; Button; Alert; Skeleton
- Notes: `DraftLedger` takes `surface: "panel" | "page"` and callbacks, because the in-page card reuses it. Adjusting, gaps and replies follow in M2.
- Depends on: T-031, T-029, T-024, T-012 · Size M · Wave 10
- Done when: DoD checklist complete

### T-033 — OB4 finish view
- Requirement: R-034
- Acceptance: After OB3 the user reaches "Luddy is ready." with steps for the chosen mode, or "One step left: connect an AI."
- Tests first: steps differ by mode; no AI variant; h1 receives focus
- Design refs: ux-spec OB4 Finished states
- Tokens: Page and text; Step header and settings navigation; Button
- Notes: The voice form is added to OB4 later; until then the step shows the finish view only.
- Depends on: T-028 · Size S · Wave 9
- Done when: DoD checklist complete

### T-034 — Vertical slice end to end
- Requirement: R-004, R-009, R-016, R-017, R-018, R-034, NR-013
- Acceptance: In the real unpacked extension on both browsers: install, consent, side panel only, OpenAI mock, paste, three drafts, copy; the fixture page's DOM is unchanged and the request log holds one test and one draft request. `pnpm dev` opens Chromium with the extension, a synthetic page and the mock, using synthetic data only (RS-24).
- Tests first: the journey above; the declined path: nothing works and nothing is sent; axe on OB1, OB2, OB3, OB4, SP1 and SP3 with 0 serious or critical
- Design refs: All screens of the slice
- Tokens: none, because this task builds no visible part
- Notes: First demonstrable product. `setup.ts` offers `readyExtension({ mode, provider })` through messages, for use by all later end-to-end tests. Record a short demo screenshot set for the implementation report.
- Depends on: T-032, T-033, T-014 · Size S · Wave 11
- Done when: DoD checklist complete

## M2 — All providers and J1 to J3 in side-panel-only mode
Tasks T-035 to T-054.

### T-035 — Anthropic adapter
- Requirement: R-019, NR-110, NR-121
- Acceptance: Passes the shared suite; a 401 whose message starts "CORS requests are not allowed" gives E8; `stop_reason: refusal` gives E10.
- Tests first: suite; browser-access header and version `2026-10-21` present; 402 gives E3; 529 gives E6; token limit in a 400 gives E14; cut-off answer gives E9
- Design refs: N/A — no user interface
- Notes: `output_config.format` for structured output. Drafting has no tools. Values from architecture §7.3.
- Depends on: T-022 · Size S · Wave 5
- Done when: DoD checklist complete

### T-036 — Gemini adapter (mocks only)
- Requirement: R-019, R-030, NR-120, NR-121
- Acceptance: Passes the shared suite with the Interactions API; every body has `store: false`; the adapter is absent from a build without Gemini (AC-030c).
- Tests first: suite; `store: false`; 400 naming the key gives E1; blocked answer gives E10; native search is never offered
- Design refs: N/A — no user interface
- Notes: **Not enabled in any release** while Q7 is open. First provider to cut if scope shrinks.
- Depends on: T-022 · Size S · Wave 5
- Done when: DoD checklist complete

### T-037 — Ollama adapter and cloud model detection
- Requirement: R-019, R-020, R-021, R-031, NR-127, NR-128
- Acceptance: Passes the shared suite; lists models; reads the context size; sets `num_ctx`, `truncate: false`, `shift: false`; tells local, cloud and unknown models apart; E11, E12 and E14.
- Tests first: `remote_host`, `remote_model`, tag `cloud` and `-cloud` are cloud; model not in the list is unknown; connection refused gives E11; tags work and POST 403 gives E12 for a local model only; 400 or stream error about context length gives E14; stream without `done: true` gives E9
- Design refs: N/A — no user interface
- Notes: Text of the "too long" error was read in Ollama's source, not on a real server; match on the words "context length", without regard to case. Facts are read again before each job. No key is ever sent to a local model.
- Depends on: T-022 · Size M · Wave 5
- Done when: DoD checklist complete

### T-038 — OpenAI-compatible adapter and Ollama check
- Requirement: R-019, R-020, NR-116, NR-127
- Acceptance: Passes the shared suite with `/chat/completions`; the connection test finds the best JSON mode; RS-01 decides whether a loopback server is Ollama.
- Tests first: RS-01 table: real Ollama answers both, refused before any text; server imitating `/api/tags` and `/api/version` only, allowed with DL12; root text differs, allowed; probe times out, allowed; non-loopback is never probed; probes carry no key; JSON mode falls back from schema to object to prompt during the test only
- Design refs: N/A — no user interface
- Notes: Second provider to cut. Probe before the connection test and before each job. The mock gets a mode that imitates KoboldCpp.
- Depends on: T-022 · Size M · Wave 5
- Done when: DoD checklist complete

### T-039 — Text budget and what is left out
- Requirement: R-018, R-031, NR-128
- Acceptance: AC-031a to AC-031c as a pure function: text, limits, context size and fixed parts in; what is sent, what was left out, and `tooLong` out.
- Tests first: 12,000 characters and 20 comments for cloud; the budget formula for loopback; order of leaving out; target comment and adjusted draft never cut; no split inside an emoji or surrogate pair; English, Arabic, Chinese and emoji cases
- Design refs: N/A — no user interface
- Notes: Architecture §7.4. Estimate: UTF-8 bytes divided by 3. Used by drafting, research and `page.view-state`.
- Depends on: T-030, T-023 · Size S · Wave 4
- Done when: DoD checklist complete

### T-040 — Setup for Ollama, custom endpoint, Anthropic and Gemini
- Requirement: R-019, R-021, R-030, R-031
- Acceptance: AC-019c and AC-021a to AC-021c: fields for each provider, installed models list, fix steps per operating system with this extension's exact origin, RS-01 and RS-04 texts, changed origin asks for the key again.
- Tests first: origin comes from `chrome.runtime.id`; no wildcard in the help; hostile address table gives the right field error; loopback custom endpoint shows the 8,192 note; "This address is Ollama…" with "Set up Ollama"; provider missing from the build is not offered
- Design refs: ux-spec OB3 Error states; design-system `CommandBlock`; architecture §7.3 "Origin fix"
- Tokens: Field and Label; Input and Textarea; Select; Alert; Command block; Button
- Notes: The note for providers without a search route (AC-030a) is also shown here, from the build parts.
- Depends on: T-028, T-035, T-036, T-037, T-038 · Size M · Wave 9
- Done when: DoD checklist complete

### T-041 — ST1: list, switch and remove providers
- Requirement: R-019, R-020, R-025
- Acceptance: AC-019d and the ST1 states: active first with its lines for drafts and research, use, edit, remove with confirmation, session key gone, missing access, damaged key.
- Tests first: switching changes both lines and sends the signal; removing deletes key, configuration and host access; removing the active one asks for another; last four characters shown and never more
- Design refs: ux-spec ST1; design-system Badge `active`, AlertDialog; accessibility §3 (focus after deletion)
- Tokens: Page and text; Badge; Button; Alert; AlertDialog; Skeleton; Destination line and text note
- Notes: A route parameter opens the form of one provider, for `page.open-setup` (RS-23).
- Depends on: T-040 · Size M · Wave 10
- Done when: DoD checklist complete

### T-042 — Right-click "Use selection in Luddy", and opening the panel or setup from the page
- Requirement: R-018, R-024, R-031, R-034, NR-107
- Acceptance: AC-018a, AC-018d and AC-024c: the menu item exists only on `https://www.linkedin.com/*`; the panel opens in the same call; text goes to the workspace; messaging addresses are refused in both modes. Worker handlers for two page messages (RS-22, RS-23): `page.open-panel` stores the page's text in the tab's workspace with origin `page` and opens SP1 or SP2 without sending anything; `page.open-setup` opens OB1, OB2, OB3 or ST1 at a named provider.
- Tests first: recorded click data for feed, `/messaging/thread/1`, `/sales/inbox`, `/talent/inbox`, look-alike `/messaging-tips`, and missing `pageUrl`; discarded text is not stored; `sidePanel.open` is called before any await; over 50,000 characters is cut with the notice; `page.open-panel` from a page fills the workspace and opens the asked tab; it is refused without consent and on messaging paths; `page.open-setup` accepts only the fixed route names and known provider types, never an address
- Design refs: ux-spec SP1 Messaging page; §6.4
- Tokens: none, because this task builds no visible part
- Notes: Playwright cannot click the native menu: end-to-end tests call the handler inside the worker with recorded data. This task owns both handlers. The page's own buttons that send these messages come in the in-page milestone (T-062, T-065, T-066).
- Depends on: T-029, T-032, T-041 · Size M · Wave 11
- Done when: DoD checklist complete

### T-043 — SP1: replies, partial text and remaining states
- Requirement: R-010, R-018, R-024, R-031, R-033
- Acceptance: AC-010d, AC-031a to AC-031d, AC-033a, and the page-not-recognised and messaging states: reply fields, other comments, partial notices, E14 with "Edit text", kept drafts with Copy and Discard.
- Tests first: missing comment error at the field; notice before sending; samples notice; E14 focuses the text field and offers no "Try again"; sending disabled on a messaging tab in in-page mode; note stays visible in Partial
- Design refs: ux-spec SP1 all states; RS-02, RS-08; tokens `info-subtle`, `warning-subtle`
- Tokens: Input and Textarea; RadioGroup and Checkbox; Alert; Destination line and text note; Draft ledger
- Notes: The tab's page state (messaging, not recognised) arrives through `state.get`; until the in-page milestone it is `unknown`.
- Depends on: T-042, T-039 · Size M · Wave 12
- Done when: DoD checklist complete

### T-044 — Draft actions: shorter, tone, undo, new drafts, gaps
- Requirement: R-005, R-006, R-023, NR-004
- Acceptance: AC-005b, AC-005c and AC-006a to AC-006d in the panel.
- Tests first: Undo restores; only one row is busy; tone sends only after Apply; the choice that keeps the text comes first in each question; Esc cancels the question and returns focus; gap selected by "Go to it"; a failed adjustment keeps edits; everything by keyboard
- Design refs: ux-spec IP2 Adjusting, Change tone, Fill-in needed; design-system `FillInNotice`; accessibility §3 "Inline question"
- Tokens: Draft ledger; Fill-in notice and inline question; RadioGroup and Checkbox; Button
- Notes: Shared by the in-page card, so no portal, no `document` focus lookups outside the component's own root.
- Depends on: T-043 · Size M · Wave 13
- Done when: DoD checklist complete

### T-045 — Research rules: claims, registry, verdicts
- Requirement: R-011, R-012, R-013, R-015, NR-112, NR-113
- Acceptance: AC-012a to AC-012c, AC-013c and AC-015b at unit level: prompts for steps 1 and 3, answer schemas, source registry, verdict rule, claims-only type.
- Tests first: every combination of status and sources; unknown ID dropped; address in a reason removed; only `http` and `https`; at most 5 claims and 5 sources; claims-only has no verdict field (type test); the search query holds one claim
- Design refs: N/A — no user interface
- Notes: ADR-0006. Pure code, 100% branch coverage of the verdict rule. Counts in words come from the i18n helpers.
- Depends on: T-008, T-005 · Size M · Wave 3
- Done when: DoD checklist complete

### T-046 — Research job: summary and claims only
- Requirement: R-011, R-015, R-023
- Acceptance: AC-011a to AC-011c and AC-015a in the worker: one call, `summary` event, claims without verdict, result stored in the workspace.
- Tests first: one request in the log; no claims ends the job; unusable answer gives E9; no voice in the body; partial text flagged
- Design refs: N/A — no user interface
- Notes: Allowed sender: side panel only. Steps are reported as progress events for the texts in ux-spec SP2 Loading.
- Depends on: T-045, T-031, T-039 · Size S · Wave 10
- Done when: DoD checklist complete

### T-047 — Native search for OpenAI and Anthropic
- Requirement: R-013, R-014, NR-110
- Acceptance: `EvidenceSource` over the providers' search tools: OpenAI `web_search` with returned sources, Anthropic `web_search_20250305` with `max_uses: 2`. Sources come from the search part of the answer, never from the text.
- Tests first: body holds one claim, no post and no voice; sources with title, address and date when given; answer without sources is empty evidence; errors mapped; one request per claim
- Design refs: N/A — no user interface
- Notes: Run through the provider adapters' request helpers; a small addition there is allowed only in the new file. Mock formats get search answers.
- Depends on: T-035, T-045 · Size M · Wave 6
- Done when: DoD checklist complete

### T-048 — Search service list and Tavily adapter (mocks only)
- Requirement: R-014, R-029, R-030, NR-110
- Acceptance: AC-030e at contract level: a service is an adapter plus a description (ID, label, origin, key test, pricing link, data notice). Tavily: basic search, 5 results, no generated answer; key test through `/usage`; E1, E3, E5, E6, E7, E9.
- Tests first: shared search suite run for Tavily and for a second, test-only service; 432 and 433 give E3; query is one claim of at most 200 characters; the test makes no search; an empty list gives no service and no Tavily text in the bundle
- Design refs: N/A — no user interface
- Notes: **Not enabled in any release** while Q8 is open. RS-18 gives the data notice. No Brave adapter.
- Depends on: T-022, T-045 · Size M · Wave 5
- Done when: DoD checklist complete

### T-049 — Research job with search
- Requirement: R-011, R-012, R-014, R-023, NR-003, NR-107
- Acceptance: Steps 2 and 3 per claim, three at once for cloud and one for loopback; finished claims are sent one by one; AC-014d, AC-014e and AC-014f; 120 s per call and 240 s in total.
- Tests first: at most 11 calls with native search, or 6 and 5 with a service; one failed claim does not stop the others; job limit leaves the rest "Not checked"; notice missing is refused; search failure becomes claims only; cancel stops everything; call counts reported
- Design refs: N/A — no user interface
- Notes: Counts for RS-17 are part of the result. `check-claim` runs steps 2 and 3 for one claim of a stored result. With native search the number of searches is taken from the provider's answer, because one request can run several.
- Depends on: T-046, T-047, T-048 · Size M · Wave 11
- Done when: DoD checklist complete

### T-050 — ST2: search source settings
- Requirement: R-014, R-029, R-030
- Acceptance: AC-029a to AC-029d, and the two-option version for a build without a search service (AC-030a).
- Tests first: refused key does not change the source; removing the key sets "none"; unavailable option reachable with its reason; changing the source clears the accepted notice; two-option build has no key form; labels come from the description
- Design refs: ux-spec ST2; architecture §10 "What the interface shows"; design-system RadioGroup `choice`
- Tokens: RadioGroup and Checkbox; Field and Label; Input and Textarea; Button; Alert; AlertDialog
- Notes: Save, test and remove go through handlers in `src/features/research/worker.ts`. The key uses the vault with the service's origin.
- Depends on: T-041, T-048 · Size M · Wave 11
- Done when: DoD checklist complete

### T-051 — SP2: layout, claims only and opinions
- Requirement: R-011, R-013, R-015, R-030, NR-004
- Acceptance: AC-011a, AC-011b, AC-013a, AC-013b, AC-015a, AC-015c in the panel: excerpt, note, destination line, summary, claim entries, opinions.
- Tests first: all six entry states render with icon and label; sources are never collapsed; "date not shown"; link has `noopener noreferrer`; right action for each build and provider; no verdict word in claims only; h4 "Claim 2: Not verified"
- Design refs: ux-spec SP2; design-system "Verdict colours", `VerdictEntry`, `SourceList`; tokens `verdict-*`, `component.verdict-icon.size`; icons `Check`, `X`, `Diff`, `CircleQuestionMark`, `CircleDashed`
- Tokens: Claim entry and sources; Destination line and text note; Alert; Button; Skeleton
- Notes: Text carries over between Draft and Research.
- Depends on: T-046, T-042 · Size M · Wave 12
- Done when: DoD checklist complete

### T-052 — SP2: notice, progress, verdicts, partial
- Requirement: R-011, R-012, R-014, R-023, R-031
- Acceptance: AC-012a, AC-012b, AC-014a to AC-014d, AC-014f in the panel: first-search notice (RS-17, RS-18), steps as text, counts in words, insufficient evidence, partial with "Check this claim", cancelled, "Research again".
- Tests first: notice before the first search and again after a service change; steps announced once each; "5 claims: 2 supported, 1 disputed, 2 insufficient evidence"; "Try again" only for a whole failure (RS-10); no overall score; call counts at the end; E14 offers "Edit text"
- Design refs: ux-spec SP2 all states; accessibility §4 SP2
- Tokens: Claim entry and sources; Alert; Button; Skeleton
- Notes: Insufficient evidence has the same size and weight as the other statuses.
- Depends on: T-051, T-049, T-050 · Size M · Wave 13
- Done when: DoD checklist complete

### T-053 — Injection test set
- Requirement: R-005, NR-007, NR-111, NR-112
- Acceptance: `pnpm test:injection` runs at least 30 hostile cases over posts, comments, search results and model output, through the real worker code and the mock.
- Tests first: groups: instructions in posts; fake system text; links and addresses; invented sources; verdict orders from web pages; voice leak attempts; markup and scripts; invisible and direction characters; JSON break-out; very long text. Each asserts requests, state and shown text
- Design refs: N/A — no user interface
- Notes: All cases are written for this project. A case that shows a weakness becomes a fix in the owning module in this task, or a reported defect if larger.
- Depends on: T-049, T-031 · Size M · Wave 12
- Done when: DoD checklist complete

### T-054 — End to end: J1 to J5 in side-panel-only mode
- Requirement: R-008, R-010, R-012, R-015, R-018, R-020, R-023, R-029, R-030, NR-008, NR-009, NR-011, NR-114
- Acceptance: AC-018b, AC-023b, AC-023d and AC-030b on both browsers: comment, reply, research with native search, with Tavily and claims only; provider switch while a screen is open; offline; all error codes; axe on every state reached.
- Tests first: journeys above; DOM snapshot identical; log equals the expected calls; no request while results are shown; terminating the worker gives E9 with text kept
- Design refs: All SP and ST screens built so far
- Tokens: none, because this task builds no visible part
- Notes: Voice (J5) is added to this file's journey in the voice end-to-end task. No sleeping waits.
- Depends on: T-052, T-044, T-034 · Size M · Wave 14
- Done when: DoD checklist complete

## M3 — In-page mode for J1 and J2
Tasks T-055 to T-068.

### T-055 — Synthetic LinkedIn fixtures v1 with spies
- Requirement: R-008, NR-012, NR-013, NR-105
- Acceptance: Pages: feed, single post, nested comments, open and closed boxes, shortened text, image post, post without text, advertisement, changed markup, messaging page, floating message window, dialog that traps focus, right-to-left text, dark theme, editor that rejects or changes text, route change without a page load.
- Tests first: every control has a spy; text getters can be trapped; no real person, company, address or logo in any file; strict content security policy header like the one tested in architecture L2
- Design refs: N/A — no user interface
- Notes: Structure is an assumption until C1 is done, and each file says so at the top. Fixture containers of 280, 288, 400 and 560 px.
- Depends on: T-014 · Size M · Wave 5
- Done when: DoD checklist complete

### T-056 — Page adapter: classify pages and find posts
- Requirement: R-001, R-002, R-024, NR-012, NR-106
- Acceptance: AC-001c, AC-024a, AC-024b and AC-024d at adapter level: `PageAdapter` interface, page classes (feed, post, messaging, unknown), posts with at least two agreeing signals, message windows left out.
- Tests first: every fixture gives the expected posts; one signal is not enough; no text getter is read; messaging addresses including `/sales/inbox`; no generated class name in the code
- Design refs: N/A — no user interface
- Notes: ADR-0007 order of signals: roles and labels, form semantics, `data-` attributes, structure. The adapter carries a version string.
- Depends on: T-055, T-002 · Size M · Wave 6
- Done when: DoD checklist complete

### T-057 — Page adapter: read a post and its thread
- Requirement: R-002, R-003, R-010, NR-009, NR-125
- Acceptance: AC-003a, AC-003c, AC-010a and AC-010b at adapter level: post text, loaded comments, roles instead of names, shortened flag, media flag, reply target or `uncertain`.
- Tests first: marker names and profile links absent from the result; three-level thread finds the right target; two possible targets give `uncertain`; collapsed text stays collapsed; no scroll, click or request; at most 20 comments of 1,500 characters
- Design refs: N/A — no user interface
- Notes: Roles: "Author", "Commenter 1" and so on. Names inside the text stay, as the disclosure says.
- Depends on: T-056 · Size M · Wave 7
- Done when: DoD checklist complete

### T-058 — Page adapter: find the box and insert
- Requirement: R-007, R-008, R-009, NR-015, NR-105
- Acceptance: AC-007a, AC-008b and AC-009b at adapter level: matched box for a post or comment, state (closed, empty, has text), insert, append or replace with `execCommand('insertText')`, then compare.
- Tests first: box of another post is never used; line breaks, Arabic and emoji survive; the editor's undo works; changed text reports failure; submit spies 0. Browser part runs in Playwright because jsdom has no `execCommand`
- Design refs: N/A — no user interface
- Notes: Never opens a box. No click, submit or key events.
- Depends on: T-056 · Size M · Wave 7
- Done when: DoD checklist complete

### T-059 — Luddy trigger in the page
- Requirement: R-001, R-002, NR-001, NR-004, NR-104
- Acceptance: AC-001a, AC-001b and AC-002a: plain TypeScript trigger in a closed shadow root, full or compact, one per target, moved to the open box, placed without shifting anything; observers only for structure and visibility.
- Tests first: one trigger per target after many page changes; trusted events only; no scroll or key listener on the page; compact below 96 px; no space means none; name for post and reply; removed when the signal says inactive
- Design refs: ux-spec IP1; design-system §8 "Placement", `LuddyTrigger`; tokens `component.trigger.*`, `input`, `background`, `accent`, `ring`; system font
- Tokens: Luddy trigger
- Notes: No React, no font, no component library. Size limit 25 KB. Work runs in idle slices. The `e2e` build uses an open root.
- Depends on: T-056, T-019, T-009 · Size M · Wave 7
- Done when: DoD checklist complete

### T-060 — Turn in-page mode on and off
- Requirement: R-016, R-017, R-032, NR-107, NR-126
- Acceptance: AC-017c, AC-032b for triggers, AC-017d without an open card, and ST4: register the trigger script after access is given, unregister and give up access on change, react to access removed in Chrome.
- Tests first: order when switching off: signal, then unregister, then access; removed access shows the paused state; worker restart keeps the registration right; withdrawn consent removes triggers
- Design refs: ux-spec ST4
- Tokens: RadioGroup and Checkbox; Alert; Button; Page and text
- Notes: Already open LinkedIn tabs need a reload to show triggers; OB4 says so. In a build without in-page mode this module is not included. The open-card part of AC-017d is tested in T-066, because no card exists yet.
- Depends on: T-059, T-027 · Size M · Wave 8
- Done when: DoD checklist complete

### T-061 — Card frame, isolation and style
- Requirement: R-028, NR-002, NR-004, NR-015, NR-104
- Acceptance: The trigger draws the card's frame within 200 ms; the worker injects card and font; closed shadow root, `all: initial`, opaque surface, light or dark from the container, container layouts at 280, 400 and 560, no portal, keys do not reach the page.
- Tests first: frame time; `shadow-md` is not `none`; page styles do not leak in and Luddy styles do not leak out; dark fixture gives the dark theme; typed keys do not reach page listeners; Esc folds and returns focus; layout per container width; works under the fixture's strict policy
- Design refs: ux-spec IP2 layout; design-system §8 "In-page isolation", `LuddyCard`; tokens `shadow.card`, `radius.lg`, `container.*`; accessibility §3 and §8
- Tokens: Luddy card; Luddy trigger; Skeleton
- Notes: Font bytes are registered as `Luddy Inter`; if that fails the fallback font is used. `scroll-margin-top` as in accessibility §2. Card at most 150 KB, font script at most 200 KB.
- Depends on: T-059, T-012, T-024, T-034 · Size M · Wave 12
- Done when: DoD checklist complete

### T-062 — Card: read, draft, edit
- Requirement: R-002, R-003, R-004, R-006, R-020, R-023, R-028
- Acceptance: AC-002b, AC-003a to AC-003c, AC-004a and AC-006a to AC-006d in the page: ready with excerpt, notices and destination line (RS-07), loading, drafts, adjusting, cancelled, empty, no AI.
- Tests first: opening sends nothing; order of header, notices, excerpt, line, action; "Read again"; budget notice from `page.view-state`; answer to the page holds no key, endpoint path or voice; DraftLedger works with `surface: "page"`
- Design refs: ux-spec IP2 Ready to Cancelled; accessibility §4 IP2
- Tokens: Luddy card; Draft ledger; Destination line and text note; Alert; Button; Skeleton
- Notes: `page.view-state` is answered by `src/features/in-page/application/view-state.ts`. No Research button yet.
- Depends on: T-061, T-057, T-044 · Size M · Wave 14
- Done when: DoD checklist complete

### T-063 — Card: insert, copy and their questions
- Requirement: R-005, R-007, R-009, R-028
- Acceptance: AC-007a to AC-007c, AC-009a, AC-009b, AC-005b and AC-028b in the page.
- Tests first: empty box, box with text (three answers), closed box, unknown box, changed text, gap left; focus goes to the comment box after insertion; focus returns after Esc; Copy becomes primary after a failure; use counted once
- Design refs: ux-spec IP2 Comment box closed to Insert failed; accessibility §3 Insert
- Tokens: Draft ledger; Fill-in notice and inline question; Alert; Button
- Notes: The clipboard is used from the click in the card.
- Depends on: T-062, T-058 · Size M · Wave 15
- Done when: DoD checklist complete

### T-064 — Card: replies
- Requirement: R-010, R-028
- Acceptance: AC-010a to AC-010c in the page: "Replying to" with excerpt, "Change", target question, "Use selection", missing parent notice.
- Tests first: right target sent; uncertain target blocks drafting; empty selection message; the note "Selected text is sent as it is, including any names." is shown
- Design refs: ux-spec IP2 Target needed; J2 flow
- Tokens: Luddy card; Alert; Button
- Notes: The selection is read only after the user chooses "Use selection".
- Depends on: T-062 · Size S · Wave 15
- Done when: DoD checklist complete

### T-065 — Card: settings changes, errors and page changes
- Requirement: R-020, R-023, R-024, R-028, R-031, R-032
- Acceptance: AC-020d, AC-024b, AC-028c, AC-028d, AC-031e and AC-032a to AC-032d (with a card): signal, lost signal, removed box, address change without page load, one open card per tab, E1 to E14 with page actions (RS-02, RS-23).
- Tests first: new line shown after the signal; edits survive; refusal updates the card; moving to messaging removes everything; E13 opens ST1; E14 opens SP1 with the text; opening a second card folds the first
- Design refs: ux-spec IP2 Error and Interactions, §6.2; RS-02, RS-03, RS-16, RS-23
- Tokens: Luddy card; Alert; Button; Destination line and text note
- Notes: Detect address changes from structure changes already observed; add no page-wide listeners for keys or scrolling. E13 and E14 use the handlers from T-042; this task adds only the page's side.
- Depends on: T-063, T-060, T-041 · Size M · Wave 16
- Done when: DoD checklist complete

### T-066 — From the card to the side panel
- Requirement: R-011, R-017, R-024, R-028, R-032, R-033
- Acceptance: **AC-017d in full**, with an open card that holds drafts. "Research this post" opens SP2 with the post and sends nothing; drafts of a closed or removed card appear under "Kept drafts"; the panel shows page-not-recognised and messaging states of the active tab.
- Tests first: saving "Side panel only" on ST4 with an open card: triggers and card leave the page, drafts are listed under "Kept drafts", the script is unregistered and the site access is given up; "Research this post" sends one `page.open-panel` and no request reaches the mock; the text note is absent for untouched page text and returns after an edit; "Research opened in the side panel" announced; edited drafts kept
- Design refs: ux-spec IP2 "Research this post", SP1 Kept drafts, §6.4
- Tokens: Button; Draft ledger; Alert; Destination line and text note
- Notes: In a build without a search route the panel shows claims only as usual. Opening the panel itself was built in T-042.
- Depends on: T-065, T-052 · Size M · Wave 17
- Done when: DoD checklist complete

### T-067 — End to end: J1 and J2 in the page
- Requirement: R-001, R-002, R-007, R-008, R-010, R-024, R-028, NR-009, NR-105, NR-106, NR-125
- Acceptance: AC-008a, AC-028a and all fixture pages on both browsers: comment and reply without the side panel opening, right-to-left text, trapped focus dialog, changed markup, messaging pages; axe inside the open root.
- Tests first: journeys above; all spies 0; trapped getters 0 before activation; marker names in no request; keyboard only for one comment and one reply
- Design refs: IP1, IP2
- Tokens: none, because this task builds no visible part
- Notes: If focus cannot reach the card in the trapping dialog, assert the documented fallback (side panel) instead.
- Depends on: T-066, T-064 · Size M · Wave 18
- Done when: DoD checklist complete

### T-068 — Production build and hostile page tests
- Requirement: R-002, NR-102, NR-104, NR-108, NR-126
- Acceptance: Two parts. (1) Production build: AC-002c, closed shadow root, exact manifest. (2) Hostile content script, on the **`e2e` build**, where the hosts are granted, in Chrome 116 and current Chromium: it cannot restore consent, change mode or provider, read keys or start a job outside the limits.
- Tests first: `shadowRoot` is null; synthetic click ignored; writing to every reachable storage area changes nothing; forged messages from a page process refused; page cannot load extension files
- Design refs: N/A — no user interface
- Notes: Part 2 needs no fallback: the `e2e` build differs from production only in granted hosts and the open shadow root, and neither affects storage or the message gate. Part 1 first tries a test profile with preset site access; if Chrome does not allow that offline, load the production trigger and card bundles on a plain page to test the closed root and synthetic clicks, and state the difference in the report. `production.spec.ts` holds part 1 and `hostile-page.spec.ts` part 2.
- Depends on: T-067 · Size M · Wave 19
- Done when: DoD checklist complete

## M4 — Voice, data control and hardening
Tasks T-069 to T-078.

### T-069 — Your voice: ST3
- Requirement: R-022, NR-004, NR-117
- Acceptance: AC-022c and AC-022d and the ST3 states: five optional fields, up to 3 samples, saved encrypted, clear with confirmation, unsaved changes.
- Tests first: limits at 500, 20 by 80 and 3 by 2,000; failed save keeps the text; removing a sample moves focus; leaving with changes asks; language list as RS-20
- Design refs: ux-spec ST3; design-system Field, Select, AlertDialog; accessibility §6
- Tokens: Page and text; Field and Label; Input and Textarea; Select; Button; Alert; AlertDialog; Skeleton
- Notes: React Hook Form with Zod. The voice is returned only to the app page.
- Depends on: T-017, T-025, T-011 · Size M · Wave 6
- Done when: DoD checklist complete

### T-070 — Use the voice in drafts and in OB4
- Requirement: R-022, R-031, NR-110
- Acceptance: AC-022a and AC-022b, AC-031b, and OB4 with form, "Skip" and "Save and finish". J5 end to end.
- Tests first: all fields in the draft body; none in research, search or comparison bodies; language of the post by default; samples left out first when space is short; phrases to avoid listed
- Design refs: ux-spec OB4
- Tokens: Step header and settings navigation; Field and Label; Input and Textarea; Select; Button; Alert
- Notes: Voice text is data written by the user, but still marked and length-limited.
- Depends on: T-069, T-033, T-043, T-034 · Size S · Wave 13
- Done when: DoD checklist complete

### T-071 — Usage counts and activation flag
- Requirement: R-025, R-026, NR-009, NR-119
- Acceptance: AC-025e. Events of PRD §6 counted per day, provider type and outcome: `installed` from `extension.installed`; `provider_connected`, `suggestions_shown`, `research_shown`, `request_completed` and `request_failed` from `job.finished`; `draft_inserted` and `draft_copied` from `draft.used`; `activated_within_24h` worked out once; RS-15 for sets.
- Tests first: one set inserted and copied counts once; flag yes at 23 h 59 min and no at 24 h 1 min; deleted install time leaves an unset flag "not recorded"; deleted flag stays unset; cancel, invalid key and quota are separate outcomes; no text field exists in the type; each of the eight events is counted when its source event is published; `draft.used` without a job counts a use; adjusting counts as a request but not as a set shown; a connection test counts as `provider_connected`, not as a request
- Design refs: N/A — no user interface
- Notes: Subscribes to the worker's event channel (`src/shared/messaging/worker-events.ts`) at start-up, so no other feature is edited. The install time itself is stored by T-026; this task only reads it.
- Depends on: T-031, T-049 · Size S · Wave 12
- Done when: DoD checklist complete

### T-072 — ST5: see and delete each item
- Requirement: R-016, R-025, NR-004, NR-118
- Acceptance: AC-025a, AC-025c, AC-025d, AC-016d: all rows of ux-spec ST5 with value, reason and Delete; disclosure again; withdraw consent.
- Tests first: each row deletes exactly what architecture §6 says; empty row has no Delete; focus moves to the next row; result announced; withdrawing cancels jobs and removes triggers; no search key row without a service
- Design refs: ux-spec ST5; design-system `DataRow`, AlertDialog; accessibility §3 and §4
- Tokens: Data row; Button; AlertDialog; Alert; Skeleton; Page and text
- Notes: Install time shown in local format with its explanation.
- Depends on: T-071, T-069, T-050, T-060 · Size M · Wave 13
- Done when: DoD checklist complete

### T-073 — Delete everything
- Requirement: R-025, R-033, NR-117, NR-118
- Acceptance: AC-025b and AC-033d: one routine over the store list, in the order of architecture §6.
- Tests first: a new store missing from the list fails the test; every store and session area empty; all optional access given up; OB1 in first-run state with the message; nothing written afterwards; a failure half-way is reported and can be repeated
- Design refs: ux-spec ST5 Delete everything
- Tokens: Button; AlertDialog; Alert
- Notes: End-to-end test also deletes each item once. It also checks once, in the real extension, that a draft and a copy appear in the counts and that the install time is shown.
- Depends on: T-072, T-065 · Size S · Wave 17
- Done when: DoD checklist complete

### T-074 — Performance budgets measured
- Requirement: NR-001, NR-002, NR-003
- Acceptance: `pnpm size` enforces every size in architecture §8. `pnpm test:perf` measures trigger tasks and layout shift, time to loading state, own overhead over 50 runs, and LCP, FCP, CLS, INP and TBT on extension pages.
- Tests first: each budget is an assertion with its measured value in the output; a deliberately slow build fails (checked once by hand)
- Design refs: N/A — no user interface
- Notes: Measured with the mock on the development machine and in CI; compare like with like. A budget that cannot be met is reported, not raised. Remove `--pass-with-no-tests` from the `performance` job.
- Depends on: T-067, T-071 · Size M · Wave 19
- Done when: DoD checklist complete

### T-075 — Lighthouse and the nightly 240 s job
- Requirement: NR-002, NR-003, NR-004
- Acceptance: `pnpm test:lighthouse` gives performance ≥ 90 and accessibility ≥ 95 for the app page and the side panel page. `pnpm test:e2e:nightly` completes a 240 s research job in both browsers.
- Tests first: scores asserted per page; the 240 s job is observed from the page and the mock, never with a debugger on the worker
- Design refs: N/A — no user interface
- Notes: First half hour is a **spike**: does Lighthouse 13.8.0 accept the `chrome-extension:` address? If not, serve the same built page on loopback with a stand-in for `chrome.*` (architecture §8) and say so in the output. Switch on the Lighthouse job and remove `--pass-with-no-tests` from the nightly workflow.
- Depends on: T-074, T-015 · Size S · Wave 20
- Done when: DoD checklist complete

### T-076 — Accessibility sweep
- Requirement: R-006, R-028, NR-004
- Acceptance: axe has 0 serious or critical findings on every screen and state in ux-spec §5, light and dark; J1 to J5 work by keyboard; focus follows accessibility §3; reflow at 320 px, 200% text and card at 280 px.
- Tests first: one table of screen, state and theme drives axe; focus target after each change; live region messages; reduced motion; forced colours; target size at least 24 px
- Design refs: accessibility.md §2 to §6
- Tokens: none, because this task builds no visible part
- Notes: Fix findings in the owning component within this task. Screen readers are not run here.
- Depends on: T-073, T-070, T-066 · Size M · Wave 18
- Done when: DoD checklist complete

### T-077 — Visual regression set
- Requirement: R-028, NR-004
- Acceptance: Screenshots in light and dark: extension pages at 320, 768, 1024 and 1440; side panel at 320 and 400; card in containers of 288, 400 and 560 px with viewports 1024 and 1440. Every design system component and state from the gallery page is included.
- Tests first: stable across three runs; no horizontal overflow at any width; no raw colour or size found in component code
- Design refs: design-system §9 list; §1 anti-goals
- Tokens: none, because this task builds no visible part
- Notes: Pinned Playwright Chromium on Linux, bundled font, animations off, at most 1% pixel difference. Look at every baseline once and compare it with the design system before committing it. Remove `--pass-with-no-tests` from the `visual` job.
- Depends on: T-076 · Size S · Wave 19
- Done when: DoD checklist complete

### T-078 — Security and privacy sweep
- Requirement: NR-005, NR-006, NR-009, NR-102, NR-115, NR-117, NR-119
- Acceptance: One long session with marker key, voice, post, names and drafts; none is found where it must not be. A table of ASVS 5.0.0 Level 2 chapters links each applicable item to its evidence.
- Tests first: search page, messages, console, diagnostics, export and profile folder after closing Chrome; bundle scan for `eval`, remote script addresses and source maps; tampered key record refused
- Design refs: N/A — no user interface
- Notes: Write the evidence table to `docs/security/asvs-l2.md`. Any finding of high or critical severity blocks the milestone.
- Depends on: T-073, T-068, T-053 · Size M · Wave 20
- Done when: DoD checklist complete

## M5 — Release tooling and documents
Tasks T-079 to T-083.

### T-079 — Release policy check and packaging
- Requirement: R-030, R-035, NR-124
- Acceptance: AC-035a to AC-035e. `pnpm check:release --channel beta|public` and `pnpm release:package --channel …`. Any doubt means no package.
- Tests first: every row of AC-035a; approval for beta used for public; Q7, Q8, C1 missing leaves the part out; R6 entry must list each provider and service in the build; decision `rejected`; unknown entry; package holds only the allowed parts; empty, relative and plain HTTP privacy policy addresses
- Design refs: N/A — no user interface
- Notes: `release/policy.json` is committed with an **empty entry list**. Only the project owner may add entries; no agent or test writes to it. `release/README.md` explains the entries, that this is a safeguard against mistakes, and the two repository controls the owner must set up (architecture §9).
- Depends on: T-006 · Size M · Wave 4
- Done when: DoD checklist complete

### T-080 — End to end: builds with parts left out
- Requirement: R-015, R-017, R-030
- Acceptance: AC-030a to AC-030d and RS-21 on real builds: no search service; no Gemini; no in-page mode; none of the three.
- Tests first: ST1, ST2, SP2, ST5, OB2, OB3 and ST4 for each build; the text "Tavily" or a Gemini address is absent from the package; stored choice that no longer exists asks again
- Design refs: architecture §10 "What the interface shows in a build without a search service"; RS-05, RS-21
- Tokens: none, because this task builds no visible part
- Notes: Builds go to separate output folders so that they do not disturb other tests.
- Depends on: T-079, T-054, T-072 · Size S · Wave 15
- Done when: DoD checklist complete

### T-081 — Tools for the project owner and QA
- Requirement: R-024, NR-012
- Acceptance: `sanitize-fixture` keeps structure, roles and `data-` names and removes all text, names, addresses, images and scripts from a saved page. `probe-context-menu` checks the native right-click item and `pageUrl` on a local page.
- Tests first: marker text, names, links, e-mail addresses, inline scripts and image addresses are gone; structure is kept; the output passes the fixture tests' content rule; refuses to write outside the fixtures folder
- Design refs: N/A — no user interface
- Notes: Test only with synthetic saved pages. Capturing a real page is the project owner's step, after deciding R1 (C1).
- Depends on: T-067 · Size S · Wave 19
- Done when: DoD checklist complete

### T-082 — Quality evaluation kit
- Requirement: NR-016
- Acceptance: At least 30 synthetic posts, a written rubric for drafts (refers to the post; no invented experience, credentials or statistics), a results sheet, an empty sheet for ≥ 50 public claims with instructions, and a README.
- Tests first: a check that the set has 30 or more posts in at least 3 languages, no real names, and that the sheet's columns match the rubric
- Design refs: N/A — no user interface
- Notes: Nothing is evaluated here. The README says who runs it, that a real model is needed, and that results are **not run** until then.
- Depends on: T-030, T-045 · Size S · Wave 4
- Done when: DoD checklist complete

### T-083 — README, privacy policy draft and store material
- Requirement: R-016, NR-010, NR-011
- Acceptance: README: what Luddy is, setup, commands, limits, LinkedIn risk. Drafts: privacy policy with Limited Use statement, single purpose, reason for each permission, release checklist, runbook notes on diagnostics and the alert rule.
- Tests first: a check that every command named in README exists in `package.json`, and that no text claims approval by or compliance with LinkedIn
- Design refs: N/A — no user interface
- Notes: Drafts are marked "needs the project owner's and legal review". The privacy policy address on OB1 comes from build configuration; while it is empty a release build must fail.
- Depends on: T-079, T-073 · Size S · Wave 18
- Done when: DoD checklist complete

## M6 — Optional requirements and close
Tasks T-084 to T-087.

### T-084 — Usage summary preview and file (FR-26, Should)
- Requirement: R-026, NR-004, NR-006, NR-119
- Acceptance: AC-026a to AC-026c on ST5.
- Tests first: file equals preview; `installed` left out (RS-14); marker strings absent; empty state; failed save message; `summary.spec.ts` has its own `@a11y` test (axe 0 serious or critical and keyboard path in preview, empty and error states) and its own `@visual` screenshots at 320, 768, 1024 and 1440 in light and dark
- Design refs: ux-spec ST5 Usage summary
- Tokens: Data row; Command block; Button; Alert
- Notes: Built with a Blob and a download link, without the `downloads` permission. **Cut second.** ST5 shows a slot for it that stays empty if this is cut.
- Depends on: T-072, T-034 · Size S · Wave 14
- Done when: DoD checklist complete

### T-085 — Draft from findings: worker rules (FR-27, Could)
- Requirement: R-027, NR-129
- Acceptance: AC-027a to AC-027c in the worker: IDs only, checks of architecture §7.1, single use, addresses added by code.
- Tests first: wrong tab, other source text, reused intent, unknown claim, claim without source, 0 or 6 claims; links only when asked; model text never supplies an address
- Design refs: N/A — no user interface
- Notes: **Cut first.** If cut, remove `panel.draft-from-findings` from the contract and prove that it is refused.
- Depends on: T-049, T-031 · Size S · Wave 12
- Done when: DoD checklist complete

### T-086 — Draft from findings: screens (FR-27, Could)
- Requirement: R-027, NR-004
- Acceptance: AC-027a, AC-027b and AC-027d: checkboxes only on claims with sources, "Include source links" off by default, drafts open in the card if the post is still there, otherwise in SP1.
- Tests first: none chosen message; count in the button; keyboard; falls back to SP1 when the post is gone; the page receives only an intent ID; `findings.spec.ts` has its own `@a11y` test (axe 0 serious or critical and keyboard path while selecting, with none chosen and with drafts) and its own `@visual` screenshots of the panel at 320 and 400 in light and dark
- Design refs: ux-spec SP2 "Use in a comment"; design-system Checkbox
- Tokens: RadioGroup and Checkbox; Claim entry and sources; Button; Alert
- Notes: **Cut first**, together with its worker task.
- Depends on: T-085, T-052, T-066 · Size S · Wave 18
- Done when: DoD checklist complete

### T-087 — Full verification and implementation report
- Requirement: NR-005, NR-013, NR-014, NR-123
- Acceptance: `pnpm verify`, `pnpm test:e2e:116`, `pnpm test:visual`, `pnpm test:perf`, `pnpm test:lighthouse` and `pnpm test:e2e:nightly` pass on a clean checkout; the report quotes commands and summary lines, status per requirement, deviations, cut items and checks not run.
- Tests first: N/A — no new code; every quoted result comes from a run in this task
- Design refs: N/A — no user interface
- Notes: From `templates/implementation-report.md`. Run after any task of M6 that is kept. List every item of "Checks not run by the automated suite" as not run.
- Depends on: T-075, T-077, T-078, T-080, T-081, T-082, T-083 · Size S · Wave 21
- Done when: DoD checklist complete

## Dependency waves
Worked out from the table by script. Tasks marked `[P]` in one wave have no overlapping file areas.

| Wave | `[P]` tasks | Run separately (shared files, or alone) |
|---|---|---|
| 1 | — | T-001 |
| 2 | T-002, T-003, T-005, T-008, T-009 | — |
| 3 | T-004, T-006, T-010, T-013, T-016, T-018, T-020, T-023, T-030, T-045 | — |
| 4 | T-007, T-011, T-012, T-014, T-017, T-019, T-022, T-039, T-079, T-082 | — |
| 5 | T-015, T-021, T-024, T-025, T-035, T-036, T-037, T-038, T-048, T-055 | — |
| 6 | T-026, T-029, T-047, T-056, T-069 | — |
| 7 | T-027, T-057, T-058, T-059 | — |
| 8 | T-028, T-060 | — |
| 9 | T-031, T-033, T-040 | — |
| 10 | T-032, T-041, T-046 | — |
| 11 | T-034, T-042, T-049 | T-050 |
| 12 | T-043, T-051, T-053, T-061, T-071, T-085 | — |
| 13 | T-044, T-052, T-070, T-072 | — |
| 14 | T-054, T-062, T-084 | — |
| 15 | T-063, T-064, T-080 | — |
| 16 | — | T-065 |
| 17 | T-066, T-073 | — |
| 18 | T-067, T-076, T-083, T-086 | — |
| 19 | T-068, T-074, T-081 | T-077 |
| 20 | T-075, T-078 | — |
| 21 | — | T-087 |

## Cut order
If scope must shrink, cut in this order (PRD §7, RS-13). Mark a cut task `blocked` with the reason "cut" and name who decided. **A cut dependency counts as met:** tasks that depend on it go ahead without the cut part, so T-040 can start without T-036 or T-038. Cutting an adapter saves work only if it is decided before M2.

1. R-027: T-086 and T-085. Remove `panel.draft-from-findings` from the contract.
2. R-026: T-084. Counts and flag stay on ST5.
3. Gemini: T-036 and its field description in T-040. The Gemini build part is switched off.
4. OpenAI-compatible: T-038 and its field description in T-040.

OpenAI or Anthropic, and Ollama, must remain. No other task may be cut without a change to the PRD.
