# Gate report — specification
Gate: spec_approved  Stage: specification  Result: PASS

Review 2, replacing review 1 (FAIL: 4 major, 6 minor). All four files in `specs/` were re-read in full from disk and judged afresh. The product, design and architecture documents were compared from review 1; ADR-0003 was read in addition, and the passages newly cited in constitution §4 were checked.

There are no blocker or major findings. All ten earlier findings are fixed. Four minor findings remain; two come from the edits (1 and 2) and two were missed in review 1 (3 and 4).

**PASS allows implementation to start with mocks and synthetic text. It accepts no risk and makes no scope decision.** R1, R6, Q7, Q8, C1 and S1 remain open for the project owner.

## Status of review 1 findings

| # | Finding | Status | Evidence |
|---|---|---|---|
| 1 | Reversed dependency; `page.open-setup` without an owner | Fixed | T-042 owns both handlers and their files. T-062, T-065 and T-066 come after it through the dependency chain. T-060 tests AC-017d without a card, T-066 in full |
| 2 | Usage counts could not be completed | Fixed | T-019 defines three worker events; T-021 publishes `job.finished`, T-031 `draft.used`, T-026 `extension.installed`. T-026 stores `installedAt`. T-071 maps all eight events. See findings 1 and 2 for details |
| 3 | Commands not exact | Fixed | Constitution §2 has valid JSON with 32 scripts. Every script name used in the four files exists there. Browser, size, manifest and Lighthouse scripts build first; both E2E scripts leave out `@nightly`, `@perf` and `@visual` |
| 4 | Interface tasks without tokens | Fixed | Table of 20 rows; every name exists in `design/tokens.json`. 32 tasks refer to valid rows; 12 state that they build no visible part |
| 5 | Overrides cited ADRs without the decision | Fixed | Architecture §7.2, §8 and §9, design system §9, threat model §6, PRD NG4 and NG5, ADR-0003 and ADR-0005 contain what is cited |
| 6 | T-010 edited the constitution | Fixed | The style is recorded in `components.json` and the implementation report |
| 7 | RS-17 understated paid searches | Fixed | The notice says each searching request can run several paid searches |
| 8 | AC-024b did not name the mode | Fixed | "Given in-page mode"; the note explains side-panel-only mode |
| 9 | T-084 and T-086 without axe or screenshots | Fixed | Both have their own `@a11y` and `@visual` tests |
| 10 | Smaller gaps | Fixed | T-068 runs the hostile script on the `e2e` build; a cut dependency counts as met; T-062 lists R-002 and T-073 lists R-033; AC-035e added; CI is in the not-run table |

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check specification` | PASS | All four artifacts `ok` |
| Constitution lists exact tooling commands and thresholds | PASS | Constitution §2 and §3. The two secret scan calls were run: exit 0 on this repository, exit 1 on a made-up key |
| Every FR maps to a requirement with Gherkin, happy and error path | PASS | 28 of 28 FRs, priorities and journeys equal to the PRD; 132 scenarios with unique IDs |
| Every requirement maps to at least one task | PASS | 35 R and 45 NR; both tables agree in both directions |
| Tasks meet the Definition of Ready | PASS | All 87 have requirement, acceptance, tests first, design references, dependencies and size S or M; interface tasks name tokens |
| Dependencies acyclic | PASS | No cycle, no unknown ID, none on a higher ID or later milestone |
| M0 has CI, token pipeline, DS primitives, environment validation | PASS | T-003 to T-007, T-010 to T-012, T-015 |
| API contract location defined | PASS | Plan §5 |
| NFR and SR traceability | PASS | 15 of 15 and 29 of 29 |
| Every scenario quoted by a task | PASS | 132 of 132, each by at least one task that lists its requirement |
| Waves and `[P]` marks | PASS | 21 waves, 82 `[P]`; no difference from the table. No two `[P]` tasks in one wave list overlapping files |
| One unambiguous execution order | PASS | Ascending task ID, with one stated exception for `[P]` tasks of the same milestone and wave. It satisfies every dependency |
| Templates: all sections kept | PASS | No section removed; no double-brace placeholders |
| `standards/coding-standards.md` | PASS | Constitution §2 to §4, T-002 |
| `standards/testing.md` | PASS | RED and GREEN per task; 80% lines and branches; 100% on security paths; no network; no automatic retries |
| `standards/definition-of-done.md` | PASS | "How to use this file" and each task's "Done when". T-001 to T-003 report missing parts of `verify:quick` as not run |
| Resolutions change no approved scope silently | PASS | RS-02 (E14) and RS-28 (extra release blocker) are new, openly stated and listed for confirmation. Only RS-17 and RS-22 changed since review 1 in substance, and neither changes scope |
| Open decisions stay open; release fails closed | PASS | R-035 and T-079: empty entry list, no package without R1 and R6; parts without approval are left out. R-030 and T-080 cover builds with and without a search service |
| Checks needing people, keys or LinkedIn listed as not run, with an owner | PASS | Requirements, "Checks not run by the automated suite" |

## Findings

1. **minor** — `specs/tasks.md` T-028 against T-008. T-028 names the job kind `connection-test`. The contract that T-008 copies from architecture §7.1 calls it `test`, and its schemas are strict.
   **Fix:** use `test` in T-028, or list the rename in RS-22.

2. **minor** — `specs/tasks.md` T-071. AC-025e says "ST5 shows", but the ST5 rows are built in T-072, after T-071. T-073 checks part of it in the real extension. T-071 also does not say how a "Check this claim" job is counted.
   **Fix:** write "AC-025e in the worker" in T-071 and quote AC-025e in T-073. State that `check-claim` counts as a request, not as `research_shown`.

3. **minor** — `specs/plan.md` §6 "Time", with `test:e2e:nightly`. The plan says the `e2e` build has shortened time limits and only the nightly test waits for real. The nightly script uses that same `e2e` build, and no task says how it gets the real 240 s limit.
   **Fix:** let each test choose shortened limits, with real limits as the default, and name the task that builds this (T-014 or T-021).

4. **minor** — `specs/tasks.md` T-042 with T-019. `sidePanel.open` must be called before any `await`, but the gate checks consent before any handler, and consent is read from IndexedDB, which is asynchronous. Both cannot hold literally.
   **Fix:** state the order: check the sender synchronously, open the panel, then check consent before storing any text. Without consent the panel shows "Luddy is off." and the text is discarded.

## Spikes
All three have workable fallbacks: loopback HTTP for the test certificate (T-014), the built page on loopback for Lighthouse (T-075), and a plain page for the closed shadow root of the production build (T-068). The hostile script test no longer depends on a fallback.

## Feasibility
By the tasks' own sizes, the plan is at most 71.5 task-days (56 M, 31 S), with a longest chain of 20.5. The PRD gives no length for "one implementation cycle", so fit cannot be confirmed. T-034 gives a working product after 34 tasks. The cut order is usable and now says that cutting an adapter saves work only if decided before M2.

## Verification
**Recomputed or run:** counts, traceability, table and detail consistency, waves, file overlap, scenario coverage, and a cycle check first tested on cyclic graphs; script names and token names; gitleaks 8.30.1, with its checksum, on this repository, on a made-up key and on a key inside `node_modules` (ignored by default); `orchestrator.py check`. From review 1: Node, pnpm and browsers on this machine, 13 pinned packages on npm, the Chrome 116 download, the shadcn CLI option, and the RS-01 texts in the Ollama and KoboldCpp sources.

**Not checked:** installing or building the stack; `shadcn init` inside a WXT project; the other project commands, since no code exists; the spikes; CI; real providers, Tavily, Ollama or KoboldCpp servers; LinkedIn; legal terms. Not every component name in the tasks was compared with the design system.

## Risks accepted
No product, legal or security risk is accepted. The four minor findings do not block. Fix each one before its task starts: finding 3 before T-014, finding 1 before T-008, finding 4 before T-019, finding 2 before T-071.

## Reviewer
`gate-reviewer`, 2026-12-23
