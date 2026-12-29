# Gate report — qa
Gate: qa_passed  Stage: qa  Result: FAIL

Review 1, of HEAD 45edef5 on `build/luddy` (last change of the app: 479d8ec). There are **2 major and 5 minor findings, and no blocker**.

- **The gate fails on two lines of its checklist, not on a known fault of the app.** Nobody has used a screen reader, and the sign-off table says "Pending".
- **The evidence I sampled holds.** Unit tests, the first-release suite, the package and the repair of D-016 gave me the results that the report states.
- **The No-go for builds with in-page mode is right.** H1 is critical and open there.

This was a review by sampling. I did not repeat every check of the report.

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check qa` | PASS | `docs/reports/qa-report.md — ok` |
| Every requirement and journey verified with evidence | PASS, with limits | `qa-report.md` 2.4 and 2.5 have a row for J1 to J5 and for each R and NR. Parts outside the first release are named. "Partly" stays at R-024, NR-004, NR-010 and NR-123; NR-004 is finding 1 |
| DS and visual, responsive | PASS | Section 4; CI job `visual` green on 479d8ec |
| Accessibility: automated | PASS | Section 5; the `@a11y` tests passed in my first-release run |
| Accessibility: keyboard | PASS | `keyboard.spec.ts` in my run; focus after "Replace edits" checked, see below |
| Accessibility: **screen reader** | **FAIL** | Section 5: "**not run**". Finding 1 |
| Performance | PASS | Section 6, measured on 2cae822; CI jobs `performance` and `lighthouse` green on 479d8ec |
| Security | PASS | Section 7; CI job `security` green on 479d8ec; package checked by me |
| Defects triaged; zero open blocker or critical | PASS for the first release | Section 8: 0 blocker, 0 critical, 1 major (D-002), 8 minor. H1 is not in this package |
| **Product owner sign-off recorded** | **FAIL** | Section 9: decision "Pending gate review", date "open". Finding 2 |
| `standards/testing.md` | PASS, with finding 3 | Commands and summary lines are quoted, and red runs are reported; `retries: 0` |
| `standards/accessibility.md` | **FAIL** | §6 lists the screen reader smoke test under QA and calls the manual checks "mandatory for release". Finding 1 |
| `standards/performance.md` | PASS | All budgets met. Laboratory values replace p75 on phones by an override in `specs/constitution.md` §4 |
| `standards/security.md` | PASS | §10: findings triaged, no open critical or high in the first release. Level 2 was checked by chapter, and the report says so |
| Template sections kept | PASS | All nine sections are there |

## The four questions of this review

**1. Can the accessibility line be met with the screen reader "not run"? No.**
- The line names three parts: automated, keyboard and screen reader. Reporting a check honestly as not run fills in the table, but does not complete the check. `workflow/gates.md` also says never to infer a pass for QA.
- `specs/requirements.md` ("Checks not run by the automated suite") allows the status "not run". It does not waive the check. `specs/constitution.md` §4 holds no override for it, and that is the only place where a standard can be overridden.
- The accessibility tree and the live regions are good evidence, but they do not show what is heard. By the standard, a journey that cannot be finished with a screen reader is a blocker. So the severity of what is unknown is open too.
- An answer in chat that the check may be skipped would not be enough by itself.

**2. Is the recorded sign-off enough? Not yet.**
- "ok" to a message with a clear recommendation is a fair yes to that recommendation. I accept it as agreement with the limits that were stated.
- That recommendation included the owner's own try with a screen reader. It has not happened, and its result may change the decision.
- The answer came before 479d8ec, and the table for the decision is still open. I cannot fill it in for the owner. The repair of D-016 alone would not need a new answer, because it adds no limit.

**3. Are the severities right? Yes for everything that is open.**

| Defect | Judgement |
|---|---|
| H1 | Critical is right. It is not in the first release: my package has no `trigger.js`, `card.js`, `attachShadow` or `registerContentScripts`, and no `content_scripts` |
| D-002 | Major is right. Private text could reach a provider, but only if the user selects it and then drafts. The owner accepted it for the first release |
| D-004 | Minor is right for what is left. "Missing announcements" is major in the standard, but the warning is announced since 2cae822 |
| D-016 | I would have rated it **major**: the focus was lost, against the project's own accessibility plan. It is fixed, so the result does not change |
| D-012, D-014 and the other open ones | Minor is acceptable. D-014 drops the user's chosen findings without a word, so it should be among the first repairs |

**4. Does the evidence cover the commit under review? Yes.**
- From 2cae822 to 479d8ec, two source files of the app changed, `draft-parts.tsx` and `use-draft-work.ts`, with two unit test files beside them. Outside the app, one browser test, one lint test and the pictures of the visual test changed. Build settings, dependencies and workflows did not.
- CI run 52628919510 ran on 479d8ec: all 8 jobs green at the first attempt. I read this through the public interface.
- 45edef5 changes only `docs/reports/qa-report.md`. Its own CI run, 52630793500, was still running when I looked.

## What I ran
In a fresh clone of 45edef5, with 3 to 6 workers:

| Check | Result |
|---|---|
| `vitest run` | `170 passed (170)` files, `5417 passed`, `11 skipped`, 40.8 s |
| `pnpm test:e2e:first-release` | `121 passed (1.6m)`, `3 skipped`, first run |
| `drafting` and `edits`, full e2e build, Chromium and Chrome 116 | `26 passed (55.7s)`, `2 skipped` |
| `drafting`, `edits`, `keyboard` on Chrome 116 with the **first-release** build | `16 passed`, `3 skipped`, `1 failed`: `drafting.spec.ts:162`. My mistake: I ran it on the build without in-page mode, and the first-release command leaves this file out (D-010). It passed with the full build |
| First-release production package | 21 files, as reported. `background.js` still holds `executeScript`, and `scripting` is in the manifest (D-006) |

**Read by me:**
- The logs of QA and the conductor for 48cc683, 2cae822, 462ce7a and 479d8ec. The totals I compared agree with the report, red runs included.
- The code of the repair of D-016.
- The system log at 23:44:29. It shows the container network starting, as the report says about the red run of E10.

**Not run by me:** complete `test:e2e` and `test:e2e:116`, visual, performance, Lighthouse, nightly, audit, secret scan, and a screen reader. For these I rely on CI and the logs.

## Findings

**1. major — `docs/reports/qa-report.md` section 5 and NR-004: no screen reader was used.** `workflow/gates.md`, `standards/accessibility.md` §6 and `docs/design/accessibility.md` §7 (J1, J3 and J4) ask for it at this stage.
- **Fix:** a person does appendix A on 479d8ec or later and fills in its tables. QA enters the result in section 5 and rates what was found.
- **Which one:** for this gate I accept one real screen reader. NVDA with Chrome is the best choice, because the plan names it. Orca is enough only if the report lists NVDA and VoiceOver as not run, and the owner approves that deviation from the plan by name.

**2. major — `docs/reports/qa-report.md` section 9: the sign-off is not recorded as a decision.**
- **Fix:** after the try, the owner says in one sentence that they accept the first release for QA, with the commit and the open defects (D-002 and the 8 minor ones, plus anything new). QA enters the decision, the date and the exact words in the table.

**3. minor — `docs/reports/qa-report.md` D-008 and 2.2: unstable tests have no named owner.** `standards/testing.md` §6 asks for a tracked entry with an owner and a time limit. A change of the computer's network turned tests red again on 479d8ec. **Fix:** name who follows D-008 and until when.

**4. minor — appendix A, step 16, covers only part of J3.** The made-up AI has no search, so every claim stays "Not verified". Verdicts with sources, which the first release can show with OpenAI and Anthropic, would not be heard. **Fix:** add a step for them, or list this part as not run.

**5. minor — `specs/constitution.md` §3: the unit suite has to stay under 60 s.** On the CI runner the step takes 115 to 152 s. The report says so. **Fix:** make it faster, or change the limit through an approved change.

**6. minor — `docs/reports/qa-report.md` section 10: the nightly workflow has never run on GitHub.** `specs/requirements.md` asks QA to read its first run. **Fix:** do this before the release.

**7. minor — D-006 and the outdated approved documents wait for approval** of `openspec/changes/first-release-documents`. **Fix:** the owner decides on it before the store review.

## Smallest way to a PASS

| No. | Action | Who |
|---|---|---|
| 1 | Do appendix A with one screen reader and fill in its tables. The report estimates about 10 minutes after the preparation | Owner, or another person with such a computer |
| 2 | Rate what was found. A blocker, critical or major finding has to be repaired and checked first | QA; the implementer if a repair is needed |
| 3 | Give the sign-off in one clear sentence, knowing the result of the try | Owner |
| 4 | Enter 1 to 3 in sections 5, 8 and 9 and in NR-004; if only Orca was used, enter the approved deviation too | QA |
| 5 | Review the gate again: only the changes, if the app stays the same | Gate reviewer |

Findings 3 to 7 do not have to be repaired for a PASS.

## Risks accepted
None is accepted by this report. Findings 3 to 7 would not block the gate by themselves. The owner's acceptance of D-002 is taken from the QA report and the conductor; I did not see the conversation.

This report permits no release and no deployment.

## Reviewer
`gate-reviewer`, 2026-12-29
