# Gate report — implementation
Gate: implementation_passed  Stage: implementation  Result: PASS

Review 4, of HEAD eaf05bb on `build/luddy` (last change of code: e6a84b6, of tests: a88b523). There is **no blocker and no major finding**, and 6 minor findings.

- **The major finding of review 3 is closed.** I sent 300,000 made-up answers through the cleaning and sorted what stayed. In drafts I found no link to a server that can exist, apart from one form that the report names itself (finding 5).
- **One new gap is in research texts only** (finding 1). I rate it minor, because such a text is no link, has no copy button and is not posted.
- **Every suite that I ran was green in its first run,** with a load of up to 190 on 32 cores.
- **This PASS says that the implementation can go to QA.** It approves no release, no deviation and no risk.

This was a review by sampling. I read all changes of code and tests since b0e22cb, not the whole code base.

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check implementation` | PASS | `docs/reports/implementation-report.md — ok` |
| All planned tasks `done`, each with RED and GREEN evidence | PASS | 87 tasks, 87 rows (counted in review 2). RED of the new fix repeated with the old `web-addresses.ts`: the two files that the report names plus the test for research texts give `72 failed, 446 passed`; the report has 71 for its two files. On the present code the two files give `509 passed`, as reported |
| Format, lint, typecheck, tokens, dependency audit, sizes, manifest, secret scan | PASS | Run by me, exit 0 each |
| Unit tests and coverage | PASS | Run by me: `5388 passed, 11 skipped`, 33 s without coverage (limit 60 s). Lines 95.72 %, branches 92.27 % |
| Browser tests | PASS | Run by me, once each: `test:e2e` `374 passed, 7 skipped`; Chrome 116 `340 passed, 2 skipped`; first release `119 passed, 3 skipped`; visual `29 passed` |
| Performance, Lighthouse, nightly | PASS | Conductor's logs: `6 passed`, exit 0, `4 passed`. Not repeated by me |
| Acceptance criteria status per requirement | PASS | Every R and NR has a row (compared in review 2). AC-005d and NR-111 hold for drafts now. AC-012c has the gap of finding 1 |
| No hardcoded visual values | PASS | `classes.test.ts` in my unit run; no visual change since review 2 |
| axe 0 serious or critical | PASS | The `@a11y` tests are part of my browser runs |
| Deviations from spec listed with approver | PASS | Counted again: 219 rows, 164 by the conductor, 55 by the owner, none without a name |
| CI | N/A for this gate | Not run, because the owner has not pushed. The report says so |
| `standards/coding-standards.md` | PASS | ESLint and Prettier clean |
| `standards/testing.md` | PASS, with finding 2 | Red runs are reported with evidence; `retries` stays 0. Three tests with many rounds got more time, and no check in them was weakened |
| `standards/security.md` | PASS, with finding 1 | Model output is cleaned with the URL parser as the judge of the tests |
| `standards/git-workflow.md` | PASS, with a limit | Conventional commits on a branch; no pull request before a push |
| `standards/design-system.md` | PASS | No change since review 2 |
| `standards/accessibility.md` | PASS for the automated part | Screen readers were not run |
| `standards/definition-of-done.md` | PASS, with a limit | "Passes in CI" and "PR approved" are met by no task, and the report says so |
| Template sections kept | PASS | All six sections are there |

## The findings of review 3

| Finding | State |
|---|---|
| 1, major: `https://'@1249763844/login` did not become a gap | **Closed,** see the next section |
| 2, minor: causes of a red run, files of a RED run | Closed. Both causes and the four files are named |
| 3, minor: `/mynetwork` and `custom-invite` | Open for the owner, now finding 3 |
| 4, minor: approved documents with old statements | Open, now finding 4 |

## How I attacked the fix
- **300,000 answers from 77 kinds of text:** schemes, slashes, quotation marks, brackets, hidden characters, wide forms, numbers as hosts. Each went through the cleaning of new drafts and of research texts, and every third one through that of a changed draft. The judge was `new URL()`, from every place on where a scheme can begin.
- **What stayed,** sorted by script, with the rest read by me (40 of 50):
  - most cases are the form of finding 5;
  - in changed drafts and research texts, the user's own address with a closing mark or a sign against it, such as `https://mine.com’`. The parser reads a name that does not exist;
  - names of quotation marks and emoji only, or with an ending that does not exist;
  - in research texts, addresses that the cleaning itself had put together. This led to finding 1.
- **The user's address was never lost or changed** in the 100,000 changed drafts.
- **Time:** 14 texts of 500,000 characters took at most 1.2 s of processor time each. An answer may have 20 times the length of a draft, which is far less.
- **Ordinary texts:** "Type http:// before it", "from http: to https: in 2019", "std::vector", "C:\Users" and "@anna" stay as they are. There are a few needless gaps, see finding 6.

## The red tests in the conductor's runs
I checked the explanations and accept them for this gate:

- **`drafting.spec.ts:63`:** the recording holds `net::ERR_NETWORK_CHANGED`, as the report says. The kernel log has many lines about container networks in those minutes.
- **`in-page-safety.spec.ts:56`, "Page crashed":** the cause is unknown, and the report says so. I found no crash or lack of memory in the system log. The whole file passed in my complete run and in 10 more rounds on Chrome 116: `270 passed`. It tests in-page mode, which the first release does not have.
- **`slice.spec.ts:240`:** only likely causes are known, because the recording is gone. It passed in my run.
- **The unit test that passed its 5 s:** the log shows only the time limit, and no wrong result.

My own complete runs count here, not a repeated run until it is green: each suite ran once, and none was red.

## Findings
All are minor and do not block.

**1. minor — `src/features/research/domain/text.ts:8-13, 19-34`.** In research texts the cleaning can put an address together. It takes out one address and then removes the space before a full stop or colon everywhere, without a second look.

| The model writes | The user sees in the research |
|---|---|
| `See evil .com and a.com now` | `See evil.com and now` |
| `See https:// :x@1249763844/login and evil.com now` | `See https://:x@1249763844/login and now` |

- **What it touches:** AC-012c says that an address the search did not return appears nowhere on the screen. `cleanQuery` uses the same step, so a query to the search could hold such a name too.
- **Why it is not major:** research text is shown as plain text. It cannot be clicked, has no copy button and is not posted. A model could write "evil dot com" there anyway. Drafts are not affected: they show a gap and move nothing together, and findings reach a draft only through a new answer that is cleaned.
- **Fix:** tidy first and look for addresses afterwards, or repeat until nothing changes. Add both rows as tests. This should be done before a release.

**2. minor — `docs/reports/implementation-report.md`, "In short" and "Open defects".** "In short" says that each large suite needed a second run, because the computer was overloaded and its network changed. The suite on Chrome 116 did not need one: its first run was green and the second was red, with an unknown cause. The crash is not among the known defects either. `standards/testing.md` §6 asks for a tracked entry. **Fix:** correct the sentence, and list the crash and `slice.spec.ts:240` as unstable tests, with somebody who watches them.

**3. minor — `/mynetwork` and `custom-invite`.** The owner has not answered. The code refuses more than the owner named, so it is on the safe side. **Fix:** the owner's answer before a release.

**4. minor — approved documents that no longer match:** ux-spec, AC-024 in `specs/requirements.md`, ADR-0006 and `architecture.md`. **Fix:** one approved change before a release.

**5. minor — letters or digits directly before `ws:` or `ftp:`,** such as `cowss:@0x4a7de204`. The report names this. The URL parser reads the whole word as another scheme without a host, so nothing opens it as it stands. I accept this.

**6. minor — needless gaps in rare texts:** "FTP:21", "WS:9", "JavaScript:The Good Parts" without a space, and `我们用https：很好`. The user sees a gap and can write the word again. The comment in `web-addresses.ts` accepts needless gaps, and I agree.

## For QA to take over
- **Not run by anybody:** screen readers, forced colours, Chrome's own permission prompt, the native right-click item, branded Chrome and Edge, a real Ollama, an independent ASVS check, and the first CI runs.
- **To look at by eye or with a screen reader:** the question about replaced text; the sample warning, which is not announced for three new drafts; OB1 in the build of the first release.
- **With a real model:** whether it keeps a mark such as `[link 1]`. If the mark is dropped, the link moves below the draft.
- **Research texts:** finding 1, if it is still open.
- **Links:** whether LinkedIn's editor or a similar one makes links of odd addresses.
- **Unstable tests:** the two of finding 2. Run the browser suites on a quiet computer.

## For the owner before a release
- `/mynetwork` and `custom-invite`.
- The 18 texts in section 1 of `docs/reports/texts-for-review.md`, read one by one. One "OK" covered all 157 texts.
- The open decisions in section 6 of the report, the pictures, and the drafts in `docs/release`.
- **H1** stays a blocker for any release with in-page mode. The first release leaves that mode out.

## What was checked
**Run by me on a88b523,** in the three clones of the conductor: everything that the checklist names as run by me, the RED run of the fix, the repeated `in-page-safety` tests, and my probes. The probe files were removed again. eaf05bb changes documents only, and `src` in the project is the same as in the clone.

**Not run by me:** performance, Lighthouse and nightly. CI has never run. The RED runs of the 87 tasks exist only as text.

## Risks accepted
Findings 1 to 6 do not block this gate. No release and no risk for the user is accepted with this.

## History
- **Review 1,** of 9519e6f, 2026-12-24: FAIL, 2 major and 7 minor findings. Full text in git at db34e63.
- **Review 2,** of 70f9342, 2026-12-29: FAIL, 1 major and 5 minor findings. Full text in git at fa82b8c.
- **Review 3,** of fa82b8c, 2026-12-29: FAIL, 1 major and 3 minor findings. Full text in git at eaf05bb.

## Reviewer
`gate-reviewer`, 2026-12-29
