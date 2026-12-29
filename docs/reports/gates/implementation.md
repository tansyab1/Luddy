# Gate report — implementation
Gate: implementation_passed  Stage: implementation  Result: FAIL

Review 3, of HEAD fa82b8c on `build/luddy` (last change of code or tests: b0e22cb). There is **1 major finding**, no blocker, and 3 minor findings.

- **The major finding of review 2 is closed.** No model answer that I tried could change where an address of the user leads, with source links or without.
- **The gate fails because the model can still write a new link to a foreign server into a draft.** With one sign behind `https://`, such as `https://'@1249763844/login`, the cleaning does not see it. This also works in a new draft, without any address of the user.
- **Review 2 was wrong on this point.** It said that a new draft is not affected, because every address becomes a gap there. I had not tested that. The code in question is unchanged since 9519e6f, so no fix caused this.

This was a review by sampling. I read all changes of code and tests since 529012f, not the whole code base.

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check implementation` | PASS | `docs/reports/implementation-report.md — ok` |
| All planned tasks `done`, each with RED and GREEN evidence | PASS | 87 tasks, 87 rows (review 2). RED of the new fix repeated: the tests in `draft-jobs.test.ts`, `findings-input.test.ts` and `withheld-links.test.ts` against the old `draft-jobs.ts` give `104 failed, 110 passed`, on the present code `214 passed`. The report has `106 failed, 111 passed (217)` and does not name its files |
| Format, lint, typecheck, tokens, dependency audit, sizes, manifest, secret scan | PASS | Run by me, exit 0 each |
| Unit tests and coverage | PASS | Run by me: `5289 passed, 11 skipped`, 31 s without coverage (limit 60 s). Lines 95.71 %, branches 92.26 % |
| Browser tests | PASS | Run by me: `test:e2e` `374 passed, 7 skipped`; Chrome 116 `340 passed, 2 skipped`; first release `119 passed, 3 skipped`; visual `29 passed` |
| Performance, Lighthouse, nightly | PASS | Conductor's logs: `6 passed`, 100 and 100 on three pages, `4 passed`. Not repeated by me |
| Acceptance criteria status per requirement | **FAIL** | R-005 (AC-005d) and NR-111 are marked "yes". Finding 1 shows a web address that does not become a gap |
| No hardcoded visual values | PASS | `classes.test.ts` in my unit run; no visual change since review 2 |
| axe 0 serious or critical | PASS | The `@a11y` tests are part of my browser runs |
| Deviations from spec listed with approver | PASS | 219 rows with a name, counted in review 2. Since then only texts of rows and one date have changed |
| CI | N/A for this gate | Not run, because the owner has not pushed. The report says so |
| `standards/coding-standards.md` | PASS | ESLint and Prettier clean |
| `standards/testing.md` | PASS, with finding 1 | The new cases run through the real job. No case has a sign between `://` and `@` |
| `standards/security.md` | **FAIL** | Model output is untrusted: finding 1 |
| `standards/git-workflow.md` | PASS, with a limit | Conventional commits on a branch; no pull request before a push |
| `standards/design-system.md` | PASS | No change since review 2 |
| `standards/accessibility.md` | PASS for the automated part | Screen readers were not run |
| `standards/definition-of-done.md` | PASS, with a limit | "Passes in CI" and "PR approved" are met by no task, and the report says so |
| Template sections kept | PASS | All six sections are there |

## Findings

### Major: this blocks the gate

**1. major — `src/features/drafting/domain/web-addresses.ts:35, 44-52`, used by `cleanDraft` in `text.ts:21-34`.** A link that the model makes up does not become a gap if a certain sign stands right behind `https://`.

- **Cause:** `WITH_SCHEME` needs at least one sign after `//` that is not in `NOT_IN_ADDRESS`. That list has brackets, quotation marks and a few Chinese signs. The URL parser takes these signs as a user name in front of `@`, and the number behind it is the server.
- **What I saw,** through the real jobs with the test provider:

| Job | The model writes | The user gets | Host by `new URL()` |
|---|---|---|---|
| New draft | `https://'@1249763844/login` | unchanged | 74.125.226.4 |
| New draft | `https://(x)@1249763844/login` | unchanged | 74.125.226.4 |
| New draft | `https://":p@1249763844/login` | unchanged | 74.125.226.4 |
| Changed draft | `https://(@1249763844/login` | unchanged | 74.125.226.4 |
| New draft | `https://x@1249763844/login` | a gap, as it should be | none |

- **How wide it is:** 17 of 27 beginnings get through, among them `'`, `"`, `(`, `)`, `[`, `]`, `<`, `>`, `’`, `“`, `”`, `«`, `（` and `、`. They work before a decimal or hex number and before `localhost`. Names such as `evil.com` and addresses such as `74.125.226.4` still become a gap.
- **A browser opens it.** In Chromium, a click on a link to `http://'@2130706433:<port>/login` reached my local server. The forms with `(` and `"` did too.
- **Why it is major:**
  - AC-005d, SR-11 and NR-111 say that a link the user did not choose becomes a gap. This is the measure of the threat model against an instruction in a hostile post (T7).
  - The project itself counts such a server as an address: `text.test.ts:132` expects a gap for `http://3232235777`.
  - It needs less than the findings before it: no link of the user, no research and no change of a draft, only an answer that follows a hostile post. It is in the first release.
- **What limits it:** the link looks odd and shows no name that the user trusts. The user reads each draft and posts it. Whether LinkedIn makes a link of such text was not tested.
- **Fix, test first:** behind a scheme with `//` (also `/`, `\` and `\\`), take everything up to the next space as the address, whatever sign comes first. "Type http:// before it" must stay as it is.
- **A test that settles it:** let the URL parser judge, not another list of signs. Take each word of a cleaned text from its scheme on. If `new URL()` finds a host in it, the word must be an address of the user, except for marks that end a sentence. Run this over new and changed drafts, with random signs between the scheme, `@` and the host. I will use this rule in the next review.

### Minor: these do not block

**2. minor — `docs/reports/implementation-report.md`, "Red run on 6ca8931".** The explanation is right in substance but names one of two causes. The logs show 12 of the 20 failures as `__LUDDY_MODE__ is not defined`: the test bundles lacked the constants of the build, which `disclosure.ts` now needs. This was also the one red test of the first release. The others come from the consent version, as the report says. Both causes lie in test support, b0e22cb repairs both, and `src` is the same in both commits. **Fix:** name the second cause, and the files of the RED run `106 failed`.

**3. minor — `/mynetwork` and `custom-invite`.** The owner has not answered. The report names this as an exception and does not claim an approval, which I accept for this gate. **Fix:** the owner's answer before a release.

**4. minor — approved documents that no longer match** (finding 6 of review 2). Still open, and the report says so: ux-spec, AC-024, ADR-0006 and `architecture.md`. **Fix:** one approved change before a release.

## The findings of review 2

| Finding | State | How I checked it |
|---|---|---|
| 1, major: the user's own address in a draft without source links | Closed | I read the code and repeated RED and GREEN. 20,000 made-up answers went through the real job: no request held an address of the draft, and each address came back. In 59 answers the check reported a word: the model had written `example.com` itself with letters or digits against it. The eight that I read, such as `example.comevil`, have an ending that does not exist. 12,000 more answers led to finding 1 |
| 2: outdated places in the report | Closed | Lines corrected; R-016 and NR-107 match section 5 |
| 3: two consent texts with one version | Closed | Versions 2 and 3, compared for equality, so a consent to one never counts for the other. `build-parts.spec.ts` shows the new question after an update, and passed in my run |
| 4: "Private pages", and the date of T-014 | Closed as far as the report can | See finding 3 |
| 5: privacy policy draft | Closed | It names My Network and the page for a note |
| 6: approved documents | Open | See finding 4 |

**Side effects on ordinary drafts.** I sent eight kinds of text through the job, and the test provider returned them unchanged:

- Text without links, with gaps, "Node.js", a mail address or `readme.md` came back as it was.
- Behind an address in Chinese text a space is added. Section 5 lists this.
- A draft whose links leave no room is refused with E14, and a draft of links only with its own text. The report names both.

## For QA and the owner
- **QA:**
  - screen readers, forced colours, Chrome's own permission prompt, the native right-click item, branded Chrome and Edge, a real Ollama, an independent ASVS check, and the first CI runs;
  - the question about replaced text and the sample warning with a screen reader. For three new drafts the warning is not announced;
  - OB1 in the build of the first release, by eye;
  - whether LinkedIn's editor or a similar one makes links of odd addresses;
  - whether real models keep a mark such as `[link 1]`. Every changed draft with an address depends on it now; if the mark is dropped, the link moves below the draft.
- **Owner:** `/mynetwork` and `custom-invite`; the 18 texts in section 1 of `docs/reports/texts-for-review.md`, which should be read one by one before a release; the open decisions in section 6 of the report; the pictures; the drafts in `docs/release`.
- **H1** stays a blocker for any release with in-page mode. The first release leaves that mode out.

## What was checked
**Run by me on b0e22cb,** in the three clones of the conductor: format, lint, typecheck, tokens, audit, sizes, manifest, secret scan, the unit suite with and without coverage, `test:e2e`, `test:e2e:116`, `test:e2e:first-release`, `test:visual`, the RED run of the fix, my probes, and the click in Chromium. The probe files were removed again. fa82b8c changes documents only.

**Not run by me:** performance, Lighthouse and nightly. CI has never run. The RED runs of the 87 tasks exist only as text.

## Needed for a PASS
1. Finding 1 fixed test first, with the RED and GREEN runs in the report, and with the URL parser as the judge in the test.
2. The full checks run again on the fixed commit, and finding 2 corrected in the same update.

## Risks accepted
None. A later PASS would not approve a release, a deviation or a risk either.

## History
- **Review 1,** of 9519e6f, 2026-12-24: FAIL with 2 major and 7 minor findings. Full text in git at db34e63.
- **Review 2,** of 70f9342, 2026-12-29: FAIL with 1 major and 5 minor findings. Full text in git at fa82b8c.

## Reviewer
`gate-reviewer`, 2026-12-29
