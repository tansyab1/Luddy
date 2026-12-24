# Gate report — implementation
Gate: implementation_passed  Stage: implementation  Result: FAIL

Review 1, of commit 9519e6f on `build/luddy`. There are **2 major findings**, no blocker, and 7 minor findings. The checks themselves are in good order: the conductor's last run of each suite is green, and every sample I ran passed. The gate fails for two reasons:

1. When a draft with source links is changed, the model can turn an address of the user into one that leads to another server. This breaks SR-11, and the code is in the first release.
2. 211 of 212 deviations have no approver, and the gate asks for one.

This was a review by sampling, not a reading of all the code. "What was checked" below says what was read and run.

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check implementation` | PASS | `docs/reports/implementation-report.md — ok` |
| All planned tasks `done`, each with RED and GREEN evidence | PASS, with minor finding 6 | 87 tasks in `specs/tasks.md`; the report has a RED and a GREEN entry for each. For several, parts of the tests came after the code, and the report says so |
| Format, lint, typecheck, build, sizes, manifest, secret scan, audit | PASS | Conductor's logs: Prettier clean, ESLint with 0 warnings, 24 commits without leaks, no known vulnerabilities, both manifests equal the snapshot, all sizes within budget |
| Tests | PASS | Conductor's logs: unit `5110 passed, 11 skipped`; browser `714 passed, 9 skipped`; first release `119 passed, 3 skipped`; visual `29 passed`. My own runs are listed below |
| Coverage of at least 80 % | PASS | 95.69 % lines, 92.22 % branches on the whole code base. Constitution §3 allows this in place of a diff figure. `vitest.config.ts:43-53` enforces it, with 100 % for the listed paths |
| CI | N/A for this gate | Never run, because the owner has not pushed. Constitution §2 foresees this, and the report says "not run" |
| Acceptance criteria status per requirement | PASS, with minor findings 3 and 4 | All 35 R and 45 NR rows are there. 131 of 132 criteria are named; AC-029d is missing |
| No hardcoded visual values | PASS | My search of `src` for hex, `rgb`, `hsl`, `oklch`, arbitrary pixel classes and inline styles found only three computed uses (`frame.ts:96`, `isolated.ts:30`, `select.tsx:55`). `classes.test.ts` passed in my run |
| axe 0 serious or critical | PASS | Screens are compared with every rule of axe, not only the serious ones (`tests/e2e/support/screens.ts:65`); the gallery filters for serious and critical. No rule is switched off. The ST5 and findings screens passed in my run |
| **Deviations from spec listed with approver** | **FAIL** | Finding 2 |
| Skipped tests are justified | PASS | 11 unit cases do not apply to the kind of provider. 7 browser cases need hosts that the production build lacks. 2 cases on Chrome 116 are a known loss of typing, listed as a defect. 3 cases need in-page mode. No `only` or `todo`; `retries: 0` |
| `standards/coding-standards.md` | PASS | ESLint is clean. No TODO and no debug output: the `console.log` calls are the output of command-line scripts. Two lint exceptions, each with its reason |
| `standards/testing.md` | PASS, with minor findings 6 and 7 | Evidence is quoted with commands and counts |
| `standards/security.md` | **FAIL** | §9, model output is untrusted: finding 1. Secrets, audit and pinned actions pass |
| `standards/git-workflow.md` | PASS, with a limit | Conventional commits on a branch. No pull request can exist before the owner pushes |
| `standards/design-system.md` | PASS | See "No hardcoded visual values"; 194 contrast pairs pass |
| `standards/accessibility.md` | PASS for the automated part | Screen readers and forced colours were not run; both belong to QA |
| `standards/definition-of-done.md` | PASS, with a limit | "Passes in CI" and "PR approved" are met by no task, and the report says so. An independent security review of 9519e6f did take place and has open findings |
| Template sections kept | PASS | All six sections are there |

## Findings

### Major: these block the gate

**1. major — `src/features/drafting/domain/withheld-links.ts:66-72`, used in `src/features/drafting/application/draft-jobs.ts:229-236`.** The model can change where an address of the user leads.

- **Cause:** the answer is cleaned while it holds the mark `[link 1]`. The address is put back afterwards, and the result is not checked again.
- **What I saw,** with the project's own `withholdLinks` and `adjustedAnswer`, for a draft with `https://example.com` between the words and one source link below:

| The model writes | The user gets | It leads to |
|---|---|---|
| `[link 1].co` | `https://example.com.co` | another domain |
| `[link 1]:x@1249763844` | `https://example.com:x@1249763844` | the server 74.125.226.4 |
| `[link 1]/other/path` | `https://example.com/other/path` | another page |

- **The second row goes further than the security review reported.** The original address becomes a user name, and the server can be any IP address. A fix that only looks for endings such as `.co` would miss it.
- **Why it is major:** SR-11 (NR-111) says that links the user did not select become a gap. A hostile post or page title can steer the model. The code runs in the side panel, so it is in the first release.
- **What limits it:** it needs a draft with source links, another address between its words, and a change such as "Shorter". Nothing is posted without the user. The source links below the draft are not affected.
- **Fix:** test first. After restoring, every address in the text must be exactly one that the user's draft had; anything else becomes a gap. Cover text directly before and after the mark, `@`, `:`, `/`, `?`, `#`, `-`, a dot, and IP addresses written as a number or in hex.

**2. major — `docs/reports/implementation-report.md` §5.** 212 deviations are listed. One was decided by the conductor. 209 say "not approved", one says "text not approved", and T-086 is "not approved as a change of R-027".

- **How I weigh this:** the list is open and detailed, and "not approved" is the honest entry. But the gate asks for an approver, and an honest "nobody" is not one. The owner's "auto approve" covers the approval of stages, not these entries. The owner's decision on drafts in the side panel settles the scope of the first release only.
- **They are not all alike.** Most are extra files, test helpers or names. A smaller group changes what an approved document says about privacy, consent, cost or safety.
- **Fix, part A, conductor:** accept or refuse each technical entry by name and date. Groups are fine if every entry belongs to one.
- **Fix, part B, owner:** put these to the owner as a short list, or bring the code back to the document:
  - **Allowed LinkedIn paths** (T-019): architecture §7.1 rule 1 asks for a supported path; the code accepts every path that is not private.
  - **Messages that work without consent** (T-019): rule 3 names no exception. The list in `src/shared/messaging/gate.ts:34` looks sensible to me, but it changes a rule about consent.
  - **Consent text in the first release:** it says that Luddy reads a post when it is opened on one, which that build cannot do. R-030 asks that every screen is honest for each set of parts.
  - **A note about a session-only key** stays in IndexedDB (T-017).
  - **Origin of the words behind a verdict** (T-046, T-052): differs from ADR-0006.
  - **A paid answer that is refused** because it quotes a writing sample, so the user pays again (review L2).
  - **Drafts from findings never open in the card** (T-086), as a lasting change of R-027.
  - **Texts that no document has,** as one list.
- Approved documents that turn out to be wrong need an approved change, among them "Page scripts cannot read the shadow root" (`docs/architecture/architecture.md:431`).

### Minor: these do not block, but belong in the same round

**3. minor — `docs/reports/implementation-report.md:243`.** AC-029d (own search not available, but reachable with its reason) has no status. It is built and tested: `src/features/research/ui/search-settings.test.tsx:181`, which passed in my run. **Fix:** name it, and add it to the criteria without an ID in a test title.

**4. minor — the same report, line 244.** R-030 is marked "yes", while the consent text is not honest for a build without in-page mode. **Fix:** "partly", until the owner has decided.

**5. minor — `withheld-links.ts:16` and `:32`.** The closing bracket at the end of an address is left outside the mark. I confirmed that `https://en.wikipedia.org/wiki/Luddite_(film)` comes back without its bracket if the model drops that sign. The link is then broken. **Fix:** keep a closing bracket that has its opening one inside the address. Fix it together with finding 1, and deal with the four low findings of the security review, which I have not seen.

**6. minor — report §1.** For T-026, T-029, T-044, T-058, T-059, T-063, T-065, T-066 and T-069, some tests were first run after the code. Most of these are browser tests beside unit tests that did fail first. This cannot be repaired afterwards. **Fix:** none for the past; write the test for finding 1 first and record its failing run.

**7. minor — constitution §3, line 116.** The limit for the unit suite is 60 s. The conductor's run took 137 s on a loaded machine, and the report does not mention the limit. **Fix:** report the time, and measure it on a quiet machine or in CI.

**8. minor — `docs/security/asvs-l2.md:16`.** V5 says that this version writes no file and that the usage export does not exist. T-084 built it: `src/features/usage/ui/save-text.ts:10`. **Fix:** correct the entry and name its tests.

**9. minor — the report is out of date in places.** Line 6 calls the changes of T-087 uncommitted. Lines 9, 118, 185, 192, 263 and 640 describe the first-release suite as red, and it has passed since. The task table repeats its heading (lines 18 to 21) and is cut in two by the empty line 65. **Fix:** update it with the new complete run, and keep the earlier red runs in the history.

## The red browser runs
I accept that neither red run shows a fault of Luddy:

- **Complete run, 1 of 714 failed.** The log says "Test timeout of 30000ms exceeded while setting up". The test had not begun. The next complete run passed. I did not open the trace; the statement about 30 ms and 17.6 s is the conductor's.
- **First-release suite, 1 of 119 failed.** It passed in the conductor's later run.

## For QA and the owner, not for this gate
- **QA:** screen readers, forced colours, Chrome's own permission prompt, branded Chrome and Edge, a real Ollama, an independent ASVS check, and the first CI runs.
- **Owner:** pushing the repository, LinkedIn's terms and real pages (R1, C1), S1, Q7 and Q8, real providers and their cost, the privacy policy and store text, and the stored pictures, which no person has approved.
- **H1** (a page can find out and change what stands in the card) stays a blocker for any release with in-page mode. It does not block this gate: the first release leaves that mode out by the owner's decision, and `scripts/check-release.mjs:53` holds the blocker.
- **Text selected in LinkedIn's floating message window** is accepted in side-panel-only mode. ADR-0004 (line 43) names this limit, so it is not a new deviation.

## What was checked
**Run by me on 9519e6f:**
- Vitest, 30 files (message gate, consent, drafting, search settings, deletion, injection, lint rules, release check, security evidence): `1609 passed, 0 failed`.
- Playwright, `findings`, `security-core`, `markers` and `privacy-data` in Chromium and Chrome 116, on the existing test build: `58 passed`.
- A probe for findings 1 and 5, in a copy of the commit outside the project.
- One run in that copy started the whole `node` test project by mistake, with 4 workers: `4308 passed, 54 skipped`. One file, `scripts/package-release.test.ts`, failed because its preparation passed 10 s. The copy has no git history and the machine was loaded, so I do not count this against the project.

**Compared by script or search:** all criteria and requirement IDs against the report, `package.json` against the constitution (one extra script, `test:e2e:first-release`, listed as a deviation), skipped tests, pinned actions, and the history against the old report, where the only difference is the note at the top.

**Not checked:** the complete browser suite, performance and Lighthouse were not repeated by me; the RED runs exist only as text in the report; most of the source code was not read.

## Needed for a PASS
1. Finding 1 fixed test first, with the RED and GREEN runs in the report. I want to see this fix before a PASS.
2. Every deviation accepted or refused by a named person or by the conductor, with the owner's answer for part B.
3. The full checks run again on the fixed commit, and the report updated.

## Risks accepted
None. A later PASS would not approve a release, a deviation or a risk either.

## Reviewer
`gate-reviewer`, 2026-12-24
