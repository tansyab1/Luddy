# QA Report — Luddy 0.1.0, first release build (side panel only)

| Field | Value |
|---|---|
| Build / commit | **479d8ec** (`build/luddy`). Since 462ce7a the app changed in two files, both for D-016 (2.10). CI ran everything on 479d8ec and is green. QA ran the first-release suite and its own probes on it; the last complete runs of all suites by QA are from 2cae822 (2.1). Earlier rounds: ab848b9, 5ff0990, 48cc683, 2cae822, 462ce7a, a909cc6 |
| Environment | Local, Linux, fresh clones outside the project folder. Chromium 160.0.8195.19, Chrome 116.0.5845.96, Chrome 159.0.8154.112, Edge 159.0.4402.72. Mocks and made-up data only: no real provider, key, paid call or LinkedIn access |
| Tester(s) | `qa-engineer` agent; did not write the app |
| Date | 2026-12-29 |
| Recommendation | **Go** for the first release build (no in-page mode, no Gemini, no Tavily) to leave QA. **No-go** for any build with in-page mode, because of H1. A screen reader has not been used, so one part of the QA gate is not met on a strict reading (section 5); the gate reviewer decides. This is no permission to publish: see section 10 |

## 1. Scope
**Judged:** the build of `LUDDY_IN_PAGE=off LUDDY_GEMINI=off LUDDY_SEARCH_SERVICES=none`. The full build was tested too, because the project's suites use it.

**H1 (a page can read and write Luddy's card) does not touch the first release.** I checked the production package:
- There is no `trigger.js` and no `card.js`. No file holds `registerContentScripts`, `attachShadow`, `execCommand` or `contenteditable`, a Google AI or Tavily address, or a source map.
- The manifest has no `content_scripts`, `web_accessible_resources` or `host_permissions`.
- In the browser, a made-up web page found no node of Luddy, no `runtime.sendMessage`, and could not load its files. So there is no card to read or cover.
- On 2cae822 the package is the same in all these points (21 files, checked again). The test with the web page ran again too.
- Left over: the worker still has the function that would inject `card.js`, a file that is not there, and the permission `scripting` is unused (D-006).

**Second round (2cae822).** I read `git diff 48cc683..2cae822 -- src tests`, tried each fix by my own steps (2.7), ran every suite completely, and ran my own browser probes again.

**Third round (462ce7a).** I read `git diff 2cae822..462ce7a -- src tests`, tried D-013 by my own steps, judged the change of the pictures (2.8), ran the suites for drafting, edits and pictures, and read the first runs of CI.

**Fourth round (a909cc6).** I read `git diff 462ce7a..HEAD` and the results of CI, and walked the first-release build along the steps of appendix A. That walk found D-016 (2.9).

**Fifth round (479d8ec).** I read `git diff a909cc6..479d8ec`, tried the repair of D-016 and what stands next to it (2.10), and ran the first-release suite.

**Not tested, and why:** section 10.

## 2. Functional verification
### 2.1 Runs
**On 479d8ec, by QA**, 4 workers or fewer, load 14 to 34:

| Command | Real output | Exit |
|---|---|---|
| Unit tests of `src/features/drafting/ui` and the card, with QA's own cases | `Test Files 11 passed (11)`, `Tests 277 passed (277)` | 0 |
| QA's probes of the focus, first-release build, Chromium and Chrome 116 | `22 passed (54.4s)` | 0 |
| `pnpm test:e2e:first-release`, first run | `1 failed`, `3 skipped`, `120 passed (1.3m)`; the red test is explained in 2.2 | 1 |
| The same tests, second run | `3 skipped`, `121 passed (1.5m)` | 0 |
| First-release production package | 21 files, no `trigger.js` or `card.js`; the manifest is the same as on 2cae822 | 0 |

**On 479d8ec, by the conductor; I read the logs:** drafting, edits and keyboard specs in both browsers `38 passed`, `2 skipped`; nightly `2 passed` in Chromium and `2 passed` in Chrome 116.

**On 479d8ec, by CI:** run 52628919510, **green at the first attempt**, all 8 jobs (`quality` with size and manifest, `security`, `e2e`, `e2e-116`, `e2e-first-release`, `visual`, `performance`, `lighthouse`). Steps: unit tests with coverage 152 s, `pnpm test:e2e` 598 s, `pnpm test:e2e:116` 515 s. I read results and times, not the full logs.

**Not run again on this computer since 2cae822:** the complete unit suite, the full Chromium and Chrome 116 suites, performance and Lighthouse. The pictures ran last on 462ce7a. For 479d8ec, CI is the only source for these.

**On a909cc6, by CI and not by QA.** GitHub Actions, pull request 1, read by me through the public interface. Both runs since the fix of D-015 are **green at the first attempt**, all 8 jobs:

| Run | Commit | Result | Step with unit tests and coverage | Step `pnpm test:e2e` | Step `pnpm test:e2e:116` |
|---|---|---|---|---|---|
| 52528715185 | 9eefbd7 | success | 115 s | 602 s | 492 s |
| 52530949155 | a909cc6 | success | 152 s | 650 s | 401 s |

The job `quality` now reaches "Build and size budgets" and "Manifest snapshot"; both passed. I read results and times, not the full logs.

**On 462ce7a, by QA.** The complete suites were left out on purpose, because the conductor ran them on the same computer at that time. I have not seen those results.

| Command | Real output | Exit |
|---|---|---|
| Unit tests of `src/features/drafting` and `tests/wiring/drafting.test.ts` | `Test Files 13 passed (13)`, `Tests 909 passed (909)` | 0 |
| `drafting.spec.ts` and `edits.spec.ts`, Chromium and Chrome 116 | `26 passed (1.9m)`, `2 skipped` | 0 |
| `pnpm test:visual` | `29 passed (17.5s)` | 0 |
| QA's own probe of the announcements, first-release build | `3 passed (45.1s)` | 0 |

**On 462ce7a, by CI and not by QA:** GitHub Actions, pull request 1, run 52526363636. The run is **red**: 7 of 8 jobs passed.

| Job | Result |
|---|---|
| `security`, `e2e`, `e2e-116`, `e2e-first-release`, `visual`, `performance`, `lighthouse` | success |
| `quality` | **failure** in the step "Unit and integration tests with coverage". One test is named: `tests/lint/rules.test.ts:305`, "applies no-floating-promises, which needs type information": `Test timed out in 30000ms`. Format, lint, types and tokens passed. **Size and manifest were skipped** |

The same test took 2.1 s here (`68 passed (68)` for its file). It checks a lint rule and not the app, so I took it for a slow runner (D-015, fixed since). The first CI run, 52523139714 on d5db017, was red too: `visual` failed, the other 7 jobs passed. I read only the results and the one error note of these runs; the full logs need a sign-in.

**Complete runs on 2cae822, all by QA**

| Command | Real output | Exit |
|---|---|---|
| `pnpm format:check`, `lint`, `typecheck` | no finding | 0 |
| `pnpm test:coverage` | `Test Files 170 passed (170)`, `Tests 5416 passed \| 11 skipped (5427)`; statements 94.78 %, branches 92.31 %, functions 95.84 %, lines 95.74 % | 0 |
| `pnpm test:e2e`, first run | **`2 failed`**, `374 passed (2.3m)`, `7 skipped` (2.2) | **1** |
| `pnpm test:e2e`, second complete run | `376 passed (1.8m)`, `7 skipped` | 0 |
| `pnpm test:e2e:116` | `342 passed (2.4m)`, `2 skipped` | 0 |
| `pnpm test:e2e:first-release`, first run | **`1 failed`**, `120 passed (1.4m)`, `3 skipped` (2.2) | **1** |
| `pnpm test:e2e:first-release`, second complete run | `121 passed (1.6m)`, `3 skipped` (all three are tests in LinkedIn's page) | 0 |
| The same files on Chrome 116 (no script exists for this) | `119 passed (1.2m)`, `5 skipped` | 0 |
| `pnpm test:visual` | `29 passed (11.4s)` | 0 |
| `pnpm test:e2e:nightly` | `4 passed`: jobs of 216 s and the 240 s limit, on both browsers | 0 |
| `pnpm test:perf`, `pnpm test:lighthouse` | `6 passed (1.2m)`; section 6 | 0 |
| `pnpm tokens:check` | `Contrast: 194 pairs pass WCAG 2.2 AA.` | 0 |
| `pnpm check:manifest` | `both builds match the snapshot. 9 packaged files scanned.` | 0 |
| `pnpm audit:deps`, `pnpm secrets:scan` | `No known vulnerabilities found`; `no leaks found` (twice) | 0 |
| `node scripts/probe-context-menu.mjs`, first-release package | `Chrome 116.0.5845.96: passed`, `Chrome 160.0.8195.19: passed` | 0 |
| QA's own browser probes, first-release build | `53 passed (2.4m)` | 0 |

**Earlier runs.** On 48cc683 all of these were green at the first try: `5413 passed`, `374 passed`, `340 passed`, first release `119 passed` and on Chrome 116 `117 passed`, visual `29 passed`, nightly `4 passed`, performance `6 passed`. The project's own suites were also green on ab848b9 and 5ff0990, except performance, Lighthouse and nightly, which I did not run there.

### 2.2 Red runs
**On 2cae822, four tests were red once, all on Chromium:**

| Test | Run | What the log shows |
|---|---|---|
| `edits.spec.ts:19` "an edit is stored if the page closes right after it" | first release, first run | No drafts after the one request; the test ended before it typed the edit |
| `drafting.spec.ts:63` "a changed draft survives the panel" | `test:e2e`, first run | "Shorter" did not change the draft |
| `slice.spec.ts:32` "install, agree, … three drafts, copy" | `test:e2e`, first run | No "Continue" after "Test connection" |
| `slice.spec.ts:240` "OB4 with the voice" | the extra run below | The same step |

- Each of them waits for the answer to **one request**, and in all four no answer came. Meanwhile another project started dozens of containers on this computer (kernel log, 13:42 to 13:49), and the load was 72 to 120. This fits `ERR_NETWORK_CHANGED` (D-008), which recordings proved in earlier red runs of the first two files.
- **For these four the cause is likely, not proven:** the next suite in the same folder deleted the recordings. That was QA's mistake.
- Repeated: `edits.spec.ts:19` `60 passed (35.2s)`; the other three, 30 times each, `90 passed (44.9s)`; and both suites completely, green. The fixes of 2cae822 do not touch the way of a request.

**On 479d8ec, one test was red once:** `side-panel.spec.ts:257` "E10: its message …" in the first run of the first-release suite. It got "OpenAI is having problems" (E6) in place of E10. The recording shows `net::ERR_NETWORK_CHANGED` for the one request, and the system log shows a container starting on this computer during the run (23:44:29). So this is D-008 again and not the repair. Repeated 6 times: `6 passed`; the whole suite again: green.

**The first-release build with the test files that its command leaves out** (drafting, research, slice, security-core, search-settings, providers, smoke, hostile-page, harness): `78 passed`, `22 failed`, exit 1. One of the 22 is `slice.spec.ts:240` above. The other 21 are the same as on ab848b9 and 48cc683 (`79 passed`, `21 failed`), where I read each one: it sets up in-page mode, Gemini or Tavily, which this build refuses, or expects another refusal word than its `mode_off`. **None shows a defect of Luddy** (D-010).

**Others**
- `pnpm check:release` without a channel (ab848b9): exit 1, "Name one channel". This refusal is intended.
- QA's own mistakes in the first round: one call with a wrong file list (`No tests found`), and two runs at once in one clone, which lost one recording.
- By the conductor on 5ff0990: `in-page-safety.spec.ts:56` "dialog" on Chrome 116. Rated in 2.3.

### 2.3 Unstable tests
| Test, Chrome 116 | Repeated | Judgement |
|---|---|---|
| `in-page-safety.spec.ts:56` "named-box" | 48cc683: `40 passed (40.7s)` | Not seen again. Why the page crashed once stays unknown |
| `slice.spec.ts:240` "OB4 at the end" | 48cc683: `40 passed (39.5s)` | Not seen again; a matter of load |
| `in-page-safety.spec.ts:56` "dialog" | 48cc683: `40 passed (27.0s)`; 2cae822, with the corrected test: `40 passed (27.7s)` | **A fault of the test, not of Luddy** (D-011, fixed) |

On "dialog": the recording shows one button, on the post *behind* the dialog, when the test took "the last button". The button *inside* the dialog came 58 ms later. The test went on trying the covered one until its time was over. A probe of my own that waits for the button in the dialog opened the card in 40 of 40 runs (20 on each browser). The race itself did not come back. It is in-page only, and the first release has no such button. Since 2cae822 the test waits for the button in the dialog.

### 2.4 Journeys, first-release build
| Journey | Result | Evidence |
|---|---|---|
| J1 Comment suggestions | pass | `side-panel.spec.ts` "J1, a comment"; `slice.spec.ts` from the install to a copied draft; three drafts in branded Chrome 159 and Edge 159; native right-click probe |
| J2 Reply suggestions | pass | `side-panel.spec.ts` "J2, a reply"; `drafting.spec.ts` "a reply, with a long text"; own probe of the question (2.7) |
| J3 Research and fact-check | pass against the mock | `side-panel.spec.ts` "J3"; `research.spec.ts` with the own search of OpenAI and Anthropic; `build-parts.spec.ts` "the first release" |
| J4 Risks, mode, connecting an AI | pass | `onboarding.spec.ts`, `ai-services.spec.ts`, `privacy-data.spec.ts`; Chrome's permission prompt (2.6) |
| J5 Voice | pass | `voice.spec.ts`, `side-panel.spec.ts` "J5" |

### 2.5 Requirements
"pass" means that the tests named for the requirement in section 3 of the implementation report exist, that I found them in my own runs, and that they passed on 2cae822, some only in the second complete run (2.2). All 106 test files listed there exist. "mock" means that no real service was asked. "Not in it" means that the part is not in the first release; its tests passed in the full build, on made-up pages only.

| Requirement | Result for the first release | Evidence and remarks |
|---|---|---|
| R-001 One control per post or box | not in it | `trigger.spec.ts`, `card-frame.spec.ts` |
| R-002 Read only after activation | pass: this build cannot read a page | `side-panel.spec.ts`; package check in section 1. Page part: `trigger.spec.ts` |
| R-003 Visible text only | not in it | `card-insert.spec.ts`, `read-post.test.ts` |
| R-004 Three distinct drafts | pass, mock | `slice.spec.ts`, `drafts.test.ts` |
| R-005 Grounded drafts, visible gaps | pass, mock | `draft-tab-actions.test.tsx`; "a gap is shown, and copying asks first" |
| R-006 Edit, regenerate, shorten, tone | pass, mock | `edits.spec.ts`, `drafting.spec.ts`; own check of addresses (section 7) |
| R-007 Insert only on request | not in it | `insert.spec.ts`; the panel offers no insert (`side-panel.spec.ts`) |
| R-008 Never operate LinkedIn's controls | pass: no script in the page | `build-parts.spec.ts`, package check |
| R-009 Copy is always there | pass | `slice.spec.ts`, `draft-tab.test.tsx` |
| R-010 Reply to the right comment | pass in the panel (AC-010d) | `drafting.spec.ts`; AC-010a to c are not in it |
| R-011 Summary, claims, opinions | pass, mock | `research.spec.ts`, `research-jobs.test.ts` |
| R-012 Four statuses with sources | pass, mock | `verdict.test.ts`, `search-job.test.ts` |
| R-013 Sources beside the claim | pass, mock | `research.spec.ts`, `evidence.test.ts` |
| R-014 Search after a notice | pass, mock | `research.spec.ts`, `research-run.test.tsx`, `nightly.spec.ts` |
| R-015 No verdict without a source | pass, mock | `verdict.test.ts`, `build-parts.spec.ts` |
| R-016 Disclosure and consent | pass | `onboarding.spec.ts`, `privacy-data.spec.ts`; OB1 by eye (section 3) |
| R-017 Choose where Luddy appears | pass for the one place there is | `build-parts.spec.ts`; AC-017c and d are not in it |
| R-018 Side-panel-only mode | pass | `side-panel.spec.ts`, native right-click probe |
| R-019 Provider types | pass, mock, four types | `ai-services.spec.ts`, contract tests. Gemini is not in it |
| R-020 Always show the destination | pass, mock | `side-panel.spec.ts`, `destination.test.ts` |
| R-021 Exact help for Ollama | pass, mock | `ai-services.spec.ts`, `connect-own.test.tsx` |
| R-022 Your voice | pass, mock, with D-004 | `voice.spec.ts`, `draft-jobs.test.ts` |
| R-023 Request states, cancel, no retry | pass, with D-008 | `side-panel.spec.ts`: E1 to E10 and E14, one request each |
| R-024 Unknown and messaging pages | partly, D-002 | `drafting.spec.ts`; own check of private paths |
| R-025 See and delete everything | pass | `privacy-data.spec.ts` |
| R-026 Usage summary | pass | `summary.spec.ts` |
| R-027 Draft from findings | pass in the panel, by the owner's decision of 2026-12-25, with D-014 | `findings.spec.ts` |
| R-028 Drafting next to the comment box | not in it | `in-page.spec.ts`, `card-changes.spec.ts` |
| R-029 Search source settings | pass for this build | `build-parts.spec.ts`. The Tavily part passed in the full build |
| R-030 Builds with and without parts | pass | `build-parts.spec.ts` on two browsers; package check |
| R-031 Text that is too long | pass, mock | `drafting.spec.ts`, `fit-source.test.ts` |
| R-032 Open screens follow changes | pass in the panel | `side-panel.spec.ts` "another provider while the panel is open" |
| R-033 Work is kept for the session | pass | `slice.spec.ts`, `markers.spec.ts` |
| R-034 Ways in, missing setup | pass | `slice.spec.ts`, `panel.test.tsx` |
| R-035 Release check fails closed | pass | `check-release.test.ts`, `package-release.test.ts`. No real package was made |
| NR-001 Page impact | not in it | Longest task 33.5 of 50 ms on 2cae822, 19.7 on 48cc683, added CLS 0. It was missed in earlier runs of the project |
| NR-002, NR-003 Speed, own overhead | pass | Section 6 |
| NR-004 WCAG 2.2 AA | **partly** | Section 5: screen readers not run; D-004 and D-012 are open |
| NR-005 ASVS Level 2 | pass by chapter | Section 7 |
| NR-006, NR-007 Keys and voice; untrusted content | pass; real models not run | `markers.spec.ts`; the injection tests are in the unit run |
| NR-008, NR-009 Network limits, privacy | pass | `security-core.spec.ts`, `guarded-fetch.test.ts`, `markers.spec.ts` |
| NR-010 Store rules | partly | Manifest pass. Privacy policy and store texts are drafts with gaps |
| NR-011 Works without the provider | pass | `side-panel.spec.ts` "offline" |
| NR-012 Replaceable page logic | not in it | `rules.test.ts`, `composer.test.ts` |
| NR-013 Offline tests | pass | `network-guard.test.ts`, `smoke.spec.ts` |
| NR-014 Chrome 116 and later | pass | Chrome 116 and Chromium 160 in full; Chrome and Edge 159 with one flow |
| NR-015 Languages | pass | `visible-text.test.ts`, `en.test.ts`. Mixed writing directions stay a known limit |
| NR-016 Evaluation kit | the kit: pass; the evaluations: **not run** | `evaluation.test.ts` |
| NR-101 to NR-103 Sender, messages, schemas | pass | `gate.test.ts`, `contracts.test.ts` |
| NR-104 Closed root, trusted events | not in it; **not met in the full build (H1)** | The implementation report says so itself |
| NR-105, NR-106, NR-125 LinkedIn controls, reading, names | not in it | `rules.test.ts`, `trigger.spec.ts`, `read-post.test.ts` |
| NR-107 Consent and notice in the worker | pass | `gate.test.ts`; own check of private paths |
| NR-108 Manifest snapshot | pass, with D-006 | `pnpm check:manifest` |
| NR-109 to NR-114 Destination, least data, clean output, sources, verdicts, no remote content | pass, mock | `jobs.test.ts`, `text.test.ts`, `evidence.test.ts`, `verdict.test.ts`, `research.spec.ts` |
| NR-115 to NR-119 CSP, endpoints, encryption, deletion, logs | pass | `bundle.production.spec.ts`, `address-rules.test.ts`, `vault.test.ts`, `privacy-data.spec.ts`, `usage-rules.test.ts` |
| NR-120 to NR-122 `store: false`, limits, Ollama advice | pass, mock | Contract tests, `streams.test.ts`, `connect-own.test.tsx` |
| NR-123 Supply chain | partly | Audit and secret scan pass, here and in CI. CI is green on 9eefbd7, a909cc6 and 479d8ec (2.1); the nightly workflow has not run there |
| NR-124, NR-126 to NR-129 Release check, state, "on this device", budget, findings | pass, mock | `check-release.test.ts`, `security-core.spec.ts`, `destination.test.ts`, `text-budget.test.ts`, `findings-intent.test.ts` |

### 2.6 Checks that the project had listed as "not run"
| Check | Result |
|---|---|
| Chrome's own permission prompt for a provider (production package of 5ff0990, Chromium 160, real key presses) | **pass.** It says "Read and change your data on api.openai.com". Allow gave exactly `https://api.openai.com/*` in 16 of 16 runs. The test then connected at once in 14; in 2 the network of this computer changed, and the second try connected (D-008). Deny and Esc gave nothing and sent nothing, and the page says so and offers "Allow access" |
| The prompt for LinkedIn | not in the first release. For a build with in-page mode: not run |
| Native right-click item | **pass** on Chrome 116 and Chromium 160, in the first-release package |
| Branded Chrome 159 and Edge 159 | **pass for one flow:** setup and three drafts, headless, new profile, e2e build. Previous Chrome: not run |

### 2.7 The fixes in 2cae822, tried by QA
| Finding | Own steps | Result |
|---|---|---|
| D-001 Chosen radio in forced colours | Chrome with `--force-high-contrast`. Colour of the middle of each radio, and a look at the picture, on: comment and reply in the panel, the panel with an error, OB2, ST1 (OpenAI and Ollama), ST2, ST4. Chosen: black (0,0,0). Not chosen: grey (239,239,239) | **fixed.** What stays of it, tabs and settings menu, is D-012 |
| D-003 "Use new text" in a reply | Six fillings of the fields, each with both answers. If the post was empty or only blanks, the comment and the other comments stay, and post and comment both reach the request. If there was a post, its comments go with it. "Keep my text" changes nothing | **fixed** |
| D-004 Announcement of the sample warning | Region with `role=status` after three new drafts: "Three drafts are ready. Ask a question: This draft may repeat words from one of your writing samples. …" | **partly fixed:** it is announced, by the name of the draft. A closed draft still shows no sign. The fix brought D-013, which is fixed in 462ce7a |
| D-005 Buttons of OB1 | At 320, 640, 767, 768, 1024 and 1440 px both have the same width and height (for example 230×44 and 230×44); no overflow, axe 0 | **fixed** |
| D-011 Test "dialog" | Read the change; repeated 40 times on Chrome 116 | **fixed** |

The new tests for D-001 and D-005 do find the fault: with the old code of the two parts they were red in 20 of 20 runs on Chromium and Chrome 116, and with the new code green in 20 of 20.

### 2.8 Third round, 462ce7a
**D-013, announcements.** I recorded each change of the live regions in the first-release build, in three flows. In each one a draft of the set repeats a writing sample.

| Step | What is announced | Result |
|---|---|---|
| Three drafts | "Three drafts are ready. Ask a question: This draft may repeat words …" | right |
| "Shorter" on another draft, whose answer repeats the sample too | "Making this draft shorter", then "Shortened." with the warning. **No second "Three drafts are ready"** | **D-013 fixed** |
| "Undo", then "Shorter" again | Nothing after "Undo"; then as above | right |
| "New drafts" | The warnings of the new set only, and none if the new set has none | right |
| "Shorter" on the second set | As on the first one | right |
| The same with a source link left out | "Three drafts are ready. 1 source link was left out because it does not fit. Ask a question: …", once | right |
| To Research and back | The regions are made again with their words in them. Screen readers mostly say nothing then; not heard in one | no finding |

**New finding on the way, D-014:** "New drafts" after "Draft with 1 finding" sends a request without the finding. In my run the first request held the finding and the first draft its link; the second request and draft held neither, and the panel said nothing about it. This is older than 462ce7a.

**The pictures with a fixed font (8772c44).** The change is sound, and it hides one small thing. I changed the app in my own clone and looked at what goes red:

| Change made for the test | Pictures | Another test |
|---|---|---|
| Line height of the card's text | red | |
| Line height of the privacy page | red | |
| Font of the card: `serif` | **green** | `card-frame.spec.ts:106` red |
| Font of the privacy page: `serif` | **green** | none of the tests with "privacy" in their name |

- Layout, sizes and spacing of both are still found. All other pages keep their real font in the pictures.
- A wrong font family of the card is caught by another test. For the privacy page nothing catches it. That page is a draft in the system font, so I count this as a remark and not as a defect.
- What the pictures cannot show for these two is a text that breaks differently in the real system font of a computer. The checks for overflow and axe still use the real font.

### 2.9 Fourth round, a909cc6
| What | Result |
|---|---|
| `git diff --stat 462ce7a..HEAD` | Three files: `docs/reports/implementation-report.md`, `docs/reports/qa-report.md`, `tests/lint/rules.test.ts`. No file of the app, the build or the workflows, so the results on 462ce7a still apply |
| D-015 | **Fixed** by 51b2bb6: the limit for loading the TypeScript program goes from 30 to 90 s; what the test checks is the same. Two runs in a row are green at the first attempt. A much slower runner could still reach the limit |
| Walk along appendix A | First-release build of a909cc6 in Chromium, keyboard only for the buttons, with the made-up AI of the appendix. I wrote down focus, live regions and the accessibility tree at each step. No screen reader ran |

**New finding, D-016:** after "New drafts" and "Replace edits" the focus is lost. It falls back to the start of the document instead of going to "Cancel" and then to the heading of the results, as `docs/design/accessibility.md` lines 139 and 140 ask. I saw it in 5 of 5 runs with changed drafts, in Chromium and Chrome 116; in 2 of 2 runs without changes the focus was right. "Three drafts are ready." is still announced, and the next Tab goes to "Add insight", so the journey can be finished.

Why it is minor: the standard names "illogical focus order" as major (`standards/accessibility.md` section 7). The order stays logical here, the result is announced, and it happens only after a change of a draft. A screen reader may jump to the top of the panel, though. If the owner's try had shown that, it would have been major. It is repaired now (2.10).

### 2.10 Fifth round, 479d8ec
**What changed:** `draft-parts.tsx` and `use-draft-work.ts`, one unit test and one browser test. "Replace edits" now reports whether it sent, and the focus follows the rule of the other buttons that send. The card of the in-page mode uses the same code.

**D-016 is fixed.** I recorded each place the focus went to, on the first-release build, by keyboard, in Chromium and Chrome 116. Every line below is the same in both browsers, and the focus never fell to the start of the document.

| After a changed draft | Where the focus goes |
|---|---|
| "New drafts", "Replace edits" | "Cancel", then the heading "Drafts for …"; one request |
| The same from "Draft comments" with the text open | the same |
| "Try again" after an error, then "Replace edits" | the same |
| "Draft with 1 finding" from Research, then "Replace edits" | the same |
| The new request fails | The text of the error; the changed draft is still there |
| "Cancel" during the new request | "Draft comments"; the changed draft is still there |
| "Keep editing", and Esc | Back to "New drafts"; nothing is sent, the draft is kept |
| The text is emptied while the question is open, then "Replace edits" | The empty field "Post text"; nothing is sent |

**The changed drafts belong to another set** (the worker finds them): tried in unit tests, not in a browser. "Replace edits" goes to "Cancel" and then to the heading, "Keep editing" back to "New drafts". In the card, "Replace edits" goes to "Cancel" in both cases.

**Appendix A, step 12:** walked again on the production package of 479d8ec with the made-up AI: "New drafts will replace your edits.", "Cancel", "Writing three drafts with …", "Three drafts are ready.", heading "Drafts for …". Steps 13 to 16 after it gave what the table says.

## 3. Product review vs PRD & UX spec
- **The question before typed text is replaced:** good. It takes the focus. "Keep my text" comes first, and Esc keeps the text. "Use new text" puts the new one in. axe finds nothing, and it fits at 320 and 400 px, light and dark. Weak point: D-007. In a reply it no longer empties the comments that belong to the new post. The question also stays if the user empties the field or drafts meanwhile.
- **The warning about a writing sample:** visible at the open draft and part of the description of its field. Since 2cae822 it is also announced after three new drafts, by the name of the draft. A closed draft shows no sign of it (D-004), and since 462ce7a a changed draft no longer repeats the announcement.
- **OB1 of the first release:** five points are fully visible without opening anything, and nothing is preselected. The texts are true for this build: no word about in-page mode, Gemini or Tavily. Title, language and Tab order are right. "Not now" leads to "Luddy is off". The two buttons have the same size since 2cae822.
- **Empty, loading and error states** are there on each screen, and each error names a way on. E6 names the wrong cause when only the network changed (D-008).
- **The owner decided on 2026-12-29** (as the conductor told me; answers to single questions, no sign-off of QA):
  - Luddy stays off on all of `/mynetwork` and on custom-invite.
  - The mark is direction A of `design/logo`.
  - D-002 is accepted for the first release.
  - The permission `scripting` is to be removed (D-006).
- **Still open with the owner:** the one approved change for approved documents that hold old statements: `ux-spec.md` (old consent text) and `design-system.md` §6 (old mark). The second is recorded as a deviation, so it is no defect of the code. The change is proposed in `openspec/changes/first-release-documents` and not approved.

## 4. Design system & visual review
| Check | Result | Notes |
|---|---|---|
| Tokens only (no hardcoded values) | pass | My search found no hex colour and no fixed size in brackets in components and styles; `pnpm lint` and `pnpm tokens:check` pass |
| shadcn components, Inter | pass | `onboarding.spec.ts` "has the font and size of the design system"; font files are in the package |
| All component states present | pass | Seen on OB1 to OB4, SP1 to SP3, ST1 to ST5, the questions and the draft policy |
| Responsive 320/768/1024/1440 | pass | No overflow on any screen at any width; screenshots looked at |
| Light/dark (if scoped) | pass | Both looked at on every screen |
| Forced colours | pass, with D-012 | Failed on 48cc683 (D-001). Looked at again with Chrome's `--force-high-contrast` |
| New mark (since 5ff0990) | pass | Sharp at 16, 32, 48 and 128 px; readable in light, dark and forced colours. On a dark toolbar the tile has little contrast, but the white sign stays clear |
| Visual regression diffs reviewed | pass | `29 passed`; a picture may differ by 1 % |

## 5. Accessibility
| Check | Result | Notes |
|---|---|---|
| axe (0 serious/critical) | pass | 0 violations of any level in 34 of 34 runs (17 screens and states, light and dark), besides the project's own tests |
| Lighthouse a11y ≥ 95 | pass | 100 on the app page (first start, stored data) and the side panel, in the full and in the first-release build |
| Keyboard-only core journeys | pass | `keyboard.spec.ts`, `onboarding.spec.ts`, `findings.spec.ts`; own walk: each stop has a visible focus and is not covered. D-016 is fixed (2.10) |
| Names, roles, announcements | pass in the accessibility tree, with D-007 | Read for OB1, the question and the warning |
| Screen reader smoke (NVDA, VoiceOver) | **not run** | No Windows or macOS here. Orca is installed, but would have spoken into the user's running session. A person has to do it: appendix A |
| Zoom 200%/400% reflow | pass | Real zoom of Chrome, every screen: no overflow, nothing cut off. Larger text spacing: the same |
| Reduced motion | pass | No skeleton animation and nothing endless. Some colour fades stay |
| Forced colours | pass, with D-012 | D-001 is fixed (2.7) |
| Contrast | pass | 194 pairs |

**Is that enough for the gate?** On a strict reading, no. `workflow/gates.md` asks for a completed screen reader part, and `docs/design/accessibility.md` section 7 plans NVDA and VoiceOver for J1, J3 and J4 at this stage. Nobody has used one. What exists is the accessibility tree, the live regions and the keyboard, which cannot show what is really heard. The owner's own try is planned as a condition before the release; a plan is no evidence. NR-004 therefore stays "partly". I still recommend that the build leaves QA, because nothing found so far stops a journey and nothing is published before the try. If the gate reviewer reads the item strictly, the try of appendix A has to come first.

## 6. Performance
Run alone; on 2cae822 by QA; the load on the computer was 22 to 46 on 32 cores. Laboratory values of a desktop. There are no field data, so no p75 on phones; the extension does not run on phones.

| Metric | Budget | Measured | Pass |
|---|---|---|---|
| LCP (highest of 3 loads) | < 2.5 s | 104 ms on both pages | yes |
| INP | < 200 ms | 48 ms, 24 ms | yes |
| CLS | < 0.1 | 0.012, 0 | yes |
| FCP / TBT | < 1.5 s / < 200 ms | 68 ms and 64 ms / 0 ms | yes |
| JS bundle (gz), app page | 300 kB | 195.44 kB | yes |
| JS bundle (gz), side panel | 300 kB | 165.54 kB | yes |
| Service worker (gz) | 120 kB | 85.9 kB | yes |
| CSS (gz), each page | 50 kB | 8 kB | yes |
| Loading state, p95 of 20 | 200 ms | 15.3 ms | yes |
| Own overhead of a request, p95 of 50 | 300 ms | 39.7 ms | yes |
| Lighthouse performance | 90 | 100 on all three pages, in both builds | yes |
| In-page only: trigger, card frame p95 | 50 ms, 200 ms | 33.5 ms, 59.5 ms | yes |

The sizes are those of the full build. The parts of the first release are not larger.

**Time of the test suites** (`specs/constitution.md` section 3: unit suite under 60 s, end-to-end under 10 minutes per browser). The unit suite took 36 to 55 s here, so it is inside the limit. **On the CI runner it is not:** 154 s by the implementation report (run 52526363636), and 115, 152 and 152 s for the step in the three green runs, all with coverage. The Chromium step there took 602, 650 and 598 s, about the 10 minutes, but that includes the builds; the time of the tests alone is not known to me. This concerns the development and not the user, so it is no defect of the app. The project has to speed it up or change the limit.

## 7. Security review
**Result: no blocker and no critical finding that touches the first release.** This is a check by chapter of ASVS 5.0.0 Level 2, with samples in code and browser. I did not check each numbered requirement one by one.

| Chapter | Own check | Result |
|---|---|---|
| V1 Encoding | No HTML sink, `eval` or `Math.random` in the code; answers are shown as text | pass |
| V2 Validation | Strict schemas; order of the gate: sender, schema, consent, mode, page limit | pass |
| V3 Web frontend | CSP of the package: `default-src 'none'`, `script-src 'self'`, no frames. `style-src` allows `'unsafe-inline'` for Radix. No message from outside is listened to; links have `noopener noreferrer` | pass |
| V4 API client, V12 Communication | One guarded way out: no redirect, cookies or referrer, a size limit, a check of the origin. 19 bad addresses refused, 4 good ones accepted | pass |
| V5 Files | One file is written: the usage summary, after a click | pass (`summary.spec.ts`) |
| V8 Authorization | 14 private paths refused, also `/%6Dessaging/` and `/feed/../messaging/`; a web page has no way in | pass, with D-002 |
| V11 Cryptography | AES-GCM 256, new IV for each write, key cannot be exported, context bound | pass |
| V13 Configuration, V15 Architecture | Manifest snapshot, audit, secret scan. In CI all three passed on 479d8ec | pass, with D-006 |
| V14 Data protection | Marker search in the profile; delete everything; no `storage.local` or `sync` | pass |
| V16 Logging | No `console` in the code; only allowed fields | pass |
| V6, V7, V9, V10, V17 | No accounts, server sessions, tokens, OAuth or WebRTC | N/A |

**Second round.** 2cae822 touches no border of trust. My browser probes of private paths and of a web page against Luddy ran again with the same result.

**Links in drafts, the fix of 48cc683** (that code has not changed since). I tried the real functions with my own data:
- 960 drafts with the user's own addresses and other names glued to them: no address was lost or changed. 80 of them hold nothing but addresses. There the answer is refused, because no words are left to change.
- 60,090 made-up answers of a hostile model with addresses in 15 spellings, also glued to each other and to the user's link: no address that can be opened stayed. "evil .com" with a space stays as words. The sign for a link in this check is mine, so it is strong evidence but no proof.

## 8. Defects
The severity is on the scale of the template. No defect was fixed by QA.

| ID | Title | Severity (blocker/critical/major/minor) | Repro steps | Status | Fix ref |
|---|---|---|---|---|---|
| H1 | A page can read the card with `window.find()`, write into it and cover it | critical, **only builds with in-page mode** | Implementation report, section 6 | open; not in the first release (section 1) | none |
| D-001 | In forced colours a chosen radio button looks like one that is not chosen | major | Start Chrome with `--force-high-contrast`; open the panel (comment or reply), OB2, ST1, ST2 or ST4. The dot is only a background colour (`src/shared/ui/radio-group.tsx`), which becomes white. Tabs and the settings menu are weak too: only bold type marks the current one. Checkboxes are fine | **fixed**, checked by QA (2.7) | 2cae822 |
| D-002 | Text selected in LinkedIn's floating message window on a public page is accepted | major | On a public page select text in the floating window and choose "Use selection in Luddy". This build cannot see where a selection was made. A note at the field asks for no private messages, and nothing is sent before the user drafts. Known to the project; I confirmed the cause in the code | open as a known limit; **accepted by the owner** for the first release on 2026-12-29, as the conductor reports. The owner had been told that Luddy takes text selected in that window, that this build cannot see where a selection was made, and that nothing is sent before the user drafts | none |
| D-003 | In a reply, "Use new text" also empties "Comment you are replying to" | minor | Choose "A reply", type only the comment, then send a selected post to Luddy and choose "Use new text". The post is filled in, the comment is gone. The question says only "The new text will replace yours." | **fixed**, checked by QA | 2cae822 |
| D-004 | The warning about a writing sample is not announced for three new drafts, and a closed draft shows no sign of it | minor | Save a sample, let the mock repeat its words, draft; listen to the live region | **partly fixed:** announced now. A closed draft still shows no sign | 2cae822 |
| D-005 | The two buttons of OB1 are not of equal size, as AC-016a and the UX spec ask | minor | Open OB1: 230×44 and 106×44 px | **fixed**, checked by QA | 2cae822 |
| D-006 | The first-release worker keeps code that would inject a missing file, and the package asks for the unused permission `scripting` | minor | Search `background.js` for `executeScript`; read the manifest. NR-108 fixes the permission, so it needs the owner's decision | open. The owner agreed on 2026-12-29 to remove `scripting`. That needs an approved change of NR-108 | proposed in `openspec/changes/first-release-documents` |
| D-007 | A second selection takes the place of a waiting one without a word | minor | Send another selection while the question is open | open | none |
| D-008 | When only the network of the computer changes, E6 blames the provider: "OpenAI is having problems" | minor | Change the network during a request (`net::ERR_NETWORK_CHANGED`). Seen in 2 of 16 prompt runs; the next try works. The same cause can turn browser tests red | open | none |
| D-009 | Chrome 116: up to 0.5 s of typing can be lost if the panel closes; a key kept for the session must be entered again if the worker ends between two writes | minor | Known to the project, not repeated by QA | open | none |
| D-010 | The first-release suite leaves out drafting, research, slice, security-core and Chrome 116, and does not say so | minor (tests) | Read the script in `package.json`; section 2.2 | open; the implementation report describes it now | none |
| D-011 | `in-page-safety.spec.ts:56` "dialog" takes the last button before the one in the dialog is there | minor (tests), in-page only | Section 2.3. The test should wait for the button in the dialog | **fixed**, checked by QA | 2cae822 |
| D-012 | In forced colours only bold type marks the current tab and the current entry of the settings menu; all of them carry the same line | minor | Start Chrome with `--force-high-contrast`; look at the tabs of the panel and the menu of ST1. This was the smaller part of D-001. Both are marked for screen readers | open | none |
| D-013 | A changed draft can bring back "Three drafts are ready" with all sample warnings, before "Shortened. …" says the same | minor, came with 2cae822 | Get three drafts, one with the sample warning; press "Shorter" on another one, and let its answer repeat the sample too. The words of the `role=status` line in `draft-parts.tsx` follow the set of drafts, so they change without three new drafts. Seen in the live region, not heard in a screen reader | **fixed**, checked by QA (2.8) | d598d6a |
| D-014 | "New drafts" after drafts from findings leaves out the chosen findings and their links, and says nothing | minor | Research a post; "Use findings in a comment"; choose a claim and "Include source links"; "Draft with 1 finding"; then "New drafts". The second request holds no finding. "Try again" after an error does keep them. No criterion of R-027 speaks about this | open | none |
| D-015 | A lint test runs into its limit of 30 s on the CI runner, which makes the job `quality` red and skips size and manifest | minor (tests) | CI run 52526363636, `tests/lint/rules.test.ts:305` | **fixed**, two green runs (2.9) | 51b2bb6 |
| D-016 | After "Replace edits" the focus is lost: neither "Cancel" nor the new drafts get it | minor | Get drafts; change one; "New drafts"; "Replace edits". `document.activeElement` was the body during the request and after it. Without a change it worked. See 2.9 for the severity | **fixed**, checked by QA (2.10) | 479d8ec |

Open blocker/critical: **0** in the first release. **1** critical (H1) for every build with in-page mode.

Open in the first release: **0 blocker, 0 critical, 1 major** (D-002, accepted by the owner), **8 minor** (D-004, D-006 to D-010, D-012, D-014). In-page only: 1 critical (H1).

Earlier: on 48cc683 2 major and 8 minor, in-page only 1 critical and 1 minor; on 2cae822 1 major and 8 minor; on 462ce7a 1 major and 9 minor (with D-015); on a909cc6 1 major and 9 minor (D-015 fixed, D-016 new).

**Advice:** nothing open has to be repaired before this build leaves QA. CI has to be green on the commit that is released, as `docs/release/checklist.md` asks; it is on 479d8ec. D-006 should be done before the store review, because the store asks for the narrowest permissions.

## 9. Sign-off
| Role | Name | Decision | Date |
|---|---|---|---|
| Product owner | Project owner | Pending gate review | open |

The decision in the table is left to the gate review; QA does not fill it in.

**The owner's answer, 2026-12-29, as the conductor reports it.** I did not see the conversation. The conductor asked two questions in chat:
1. Does the owner sign off the first release with its stated limits: no floating chat in the page, 9 small defects, not tried with real AI, LinkedIn or real people? The conductor said that this is no permission to release.
2. Will the owner try a screen reader for about 10 minutes with written steps, or accept that it is skipped for the first release?

The conductor recommended to sign off, and to try the screen reader before the release. The whole answer was: **"ok"**. The conductor reads it as agreement with that recommendation: the product owner signs off the first release for QA. It is **not permission to deploy**.

What the answer does not cover:
- **D-016** was found afterwards and is repaired. The conductor says that the owner has been told about it and its repair in chat, and has not answered. So no agreement is recorded. Of the 9 small defects in the question, D-015 is fixed too; the other 8 are the ones still open.
- D-002 (major) was not among the 9. The owner accepted it separately, earlier on the same day (section 8).

## 10. Not run
| Check | Why | Who |
|---|---|---|
| Every suite on 479d8ec by QA | Other heavy work on this computer. CI ran them all on 479d8ec, green; QA ran the first-release suite. Lighthouse and performance by QA are from 2cae822 | QA on request |
| The nightly workflow on GitHub | `nightly.yml` has never run there. The same tests passed here on 2cae822 | Conductor, then QA reads it |
| **Screen reader: open item for deployment** | No machines for NVDA and VoiceOver; Orca was not tried. The owner is to do appendix A before the release | Owner |
| Windows and macOS in general | No machines | A person with those systems |
| Real Ollama, KoboldCpp | Not installed here | QA on such a machine |
| Real providers and their searches | Keys, cost and terms | Owner authorises |
| Quality of drafts (≥ 30 posts) and verdicts (≥ 50 claims) with a real model | Needs a model | Owner or QA |
| LinkedIn's real pages | No access allowed; for the first release this concerns the right-click on a real page | Owner, after R1 |
| Moderated test with 5 people, 5 interviews | Needs people | Owner |
| Previous Chrome; more than one flow in Chrome and Edge | Not installed; only one flow was driven | QA or a person |
| `check:release` and `release:package` for a channel | No approval in `release/policy.json` | Owner |
| Store review, legal advice, privacy policy, provider terms | Outside engineering | Owner |
| Each numbered ASVS requirement | Only chapters with samples | Security reviewer, if wanted |

**Before publishing**, `docs/release/checklist.md` still lists R1, R6, S1, the address of the privacy policy and the consent text as open. A Go of QA settles none of them.

## Appendix A. Trying Luddy with a screen reader
**Time:** about 10 minutes once everything is prepared (an estimate; nobody has done it yet). **Costs:** nothing. It uses a made-up AI on your computer and no real post.

The words in quotes come from a909cc6, and steps 12 to 16 again from 479d8ec: I walked these steps in Chromium with the panel page in a tab, and read what the page offers to a screen reader. What is really spoken can differ in order and wording. That is what this try is for.

### A.1 Prepare
1. **Build** in the project folder. On Windows use Git Bash for this line. `pnpm install` and Node 24 are needed once.

   ```bash
   LUDDY_IN_PAGE=off LUDDY_GEMINI=off LUDDY_SEARCH_SERVICES=none pnpm build
   ```

2. **Save the made-up AI** outside the project as `made-up-ai.mjs`, and start it with `node made-up-ai.mjs`. It says "The made-up AI is ready."

   ```js
   // A made-up AI for the screen reader try. It costs nothing and sends nothing anywhere.
   import { createServer } from "node:http";
   const SAMPLE = "Last winter our whole planning team rebuilt the depot schedule by hand, twice.";
   const answers = {
     ok: { ok: true },
     "counterpoint,insight,question": {
       insight: "Small teams hear about a problem sooner, so they often fix it sooner.",
       question: `${SAMPLE} Did your team see the same?`,
       counterpoint: "More releases are not always better for the people who use them.",
     },
     text: { text: "Small teams often fix problems sooner." },
     "claims,opinions,summary": {
       summary: "The post says that small teams release more often.",
       opinions: ["Small teams are better."],
       claims: [{ text: "Small teams release twice as often.", query: "release frequency small teams" }],
     },
   };
   createServer(async (request, response) => {
     if (request.method !== "POST") return response.writeHead(404).end();
     let body = "";
     for await (const part of request) body += part;
     const asked = JSON.parse(body).response_format?.json_schema?.schema?.required ?? [];
     const content = JSON.stringify(answers[[...asked].sort().join()] ?? {});
     response.writeHead(200, { "content-type": "text/event-stream" });
     const send = (choice) => response.write(`data: ${JSON.stringify({ choices: [choice] })}\n\n`);
     setTimeout(() => {
       send({ delta: { content }, finish_reason: null });
       send({ delta: {}, finish_reason: "stop" });
       response.end("data: [DONE]\n\n");
     }, 1500);
   }).listen(8123, "127.0.0.1", () => console.log("The made-up AI is ready. Stop it with Ctrl+C."));
   ```

3. **Use a new Chrome profile**, so no other data is touched.
4. **Start the screen reader.** Then load Luddy: open `chrome://extensions`, turn on "Developer mode", choose "Load unpacked" and take the folder `.output/production/chrome-mv3`. A tab with the setup opens.

| | NVDA, Windows | VoiceOver, macOS | Orca, Linux |
|---|---|---|---|
| Start and stop | Ctrl+Alt+N; stop with NVDA+Q | Cmd+F5 | Super+Alt+S on GNOME, or run `orca` |
| Read on | Down arrow | Ctrl+Option+Right arrow | Down arrow |
| Next heading | H | Ctrl+Option+Cmd+H | H |
| Next control | Tab | Tab | Tab |
| Press a button | Enter | Ctrl+Option+Space | Enter |
| See the spoken words | Tools, Speech viewer | Caption panel, on by default | none |

Between the page and the side panel, use F6.

### A.2 Steps
| No. | Do this | You should hear | Result (yes / no) | What you heard instead |
|---|---|---|---|---|
| 1 | **Consent.** In the setup tab, read from the top | "Step 1 of 4", heading "Before you start", five points that are headings, buttons "I am 18 or older and I agree" and "Not now" | | |
| 2 | Choose "I am 18 or older and I agree" | Heading "Where should Luddy appear?" | | |
| 3 | Choose "Continue" without a choice | "Choose where Luddy should appear." | | |
| 4 | Choose "Side panel only", then "Continue" | Heading "Connect an AI" | | |
| 5 | **Connect.** Choose "OpenAI-compatible". Base URL `http://127.0.0.1:8123/v1`, Model `made-up`, no key. "Test connection". Chrome asks for access to 127.0.0.1: "Deny" has the focus, choose "Allow" | Each field by its name; Chrome's question; "Testing the connection to OpenAI-compatible"; "Connected. made-up replied." | | |
| 6 | "Continue", then "Skip" | Heading "How should drafts sound?", then "Luddy is ready." | | |
| 7 | **Drafts.** Open the panel with Alt+Shift+L (or the Luddy button of Chrome). Go to "Draft comments" and press it with no text | Heading "Luddy", tabs "Draft" and "Research"; then the field "Post text" with "Add the post text first." | | |
| 8 | Type "Small teams release twice as often as large ones." and press "Draft comments" | "Cancel"; "Writing three drafts with 127.0.0.1:8123, made-up"; "Three drafts are ready."; heading "Drafts for …" | | |
| 9 | Go through the three drafts with Tab | "Add insight", expanded; field "Draft: Add insight"; "Ask a question" and "Offer a counterpoint", collapsed | | |
| 10 | **Change.** Press "Shorter", then "Undo" | "Making this draft shorter", "Shortened."; after "Undo" the field "Draft: Add insight". No word that it was undone | | |
| 11 | **Copy.** Press "Copy" | "Copied. Paste it into LinkedIn's comment box." | | |
| 12 | Type something into the draft. Press "New drafts", then "Replace edits" | "New drafts will replace your edits."; "Cancel"; "Writing three drafts with …"; "Three drafts are ready."; heading "Drafts for …". Before 479d8ec the reader's place was lost here (D-016) | | |
| 13 | **Settings.** Press "Settings" in the panel. In the new tab go to "Your voice", "Add a sample", and enter as Sample 1: "Last winter our whole planning team rebuilt the depot schedule by hand, twice." Press "Save voice" | Heading "Your voice"; the menu says which page is the current one; field "Sample 1"; "1 sample set" | | |
| 14 | Back in the panel press "New drafts" | "Three drafts are ready. Ask a question: This draft may repeat words from one of your writing samples. Check it before you use it." **Known, D-004:** the closed draft "Ask a question" itself gives no sign; the warning is there again when you open it | | |
| 15 | **Error.** Stop the made-up AI with Ctrl+C. Press "New drafts" | "127.0.0.1:8123 is having problems. Try again later or switch provider."; then the button "Switch provider". The drafts are still there | | |
| 16 | **Research.** Start the made-up AI again. Tab "Research", then "Research this text" | "Reading the text", "Finding claims", "1 claim, not verified"; heading "Summary"; heading "Claim 1: Not verified" | | |

### A.3 Judge and clean up
| Question | Answer |
|---|---|
| Date, system, screen reader and version, Chrome version | |
| Commit (`git rev-parse --short HEAD`) | |
| Could you finish steps 1 to 6, 7 to 12, and 16 without looking at the screen? | |
| Was a message missing, spoken twice, or cut off? At which step? | |
| Step 12: where was the reader after "Replace edits"? | |

- A journey that cannot be finished is a blocker. A missing message is major (`standards/accessibility.md` section 7). Both stop the release.
- One system answers only for itself. The plan names NVDA and VoiceOver; Orca alone does not replace them.
- Afterwards remove Luddy in `chrome://extensions`, stop the made-up AI, and give the two tables to QA.
