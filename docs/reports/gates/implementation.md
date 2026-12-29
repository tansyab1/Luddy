# Gate report — implementation
Gate: implementation_passed  Stage: implementation  Result: FAIL

Review 2, of HEAD 70f9342 on `build/luddy` (last code change: 529012f). There is **1 major finding**, no blocker, and 5 minor findings.

- **Both major findings of review 1 are closed as they were written.** A draft with source links keeps its addresses, and every deviation names an approver. All suites that I ran are green.
- **The gate fails because the same fault is still in the ordinary path.** If a draft has no source links, a model that changes it can still turn the user's own address into one that leads to another server. Review 1 looked only at drafts with source links and missed this. The code is older than 9519e6f, so the fixes did not cause it.

This was a review by sampling. I read all changes to the source and tests since 9519e6f, not the whole code base.

## Checklist

| Item | Result | Evidence |
|---|---|---|
| `orchestrator.py check implementation` | PASS | `docs/reports/implementation-report.md — ok` |
| All planned tasks `done`, each with RED and GREEN evidence | PASS | 87 task IDs in `specs/tasks.md`, 87 task rows in the report. I repeated the RED run for the address fix: the new tests against the code of 9519e6f give `36 failed, 10 passed`, on the present code `46 passed`, as reported. Some older tests came after the code (review 1, finding 6), and the report says so |
| Format, lint, typecheck, tokens, dependency audit | PASS | Run by me, exit 0; `No known vulnerabilities found` |
| Unit tests | PASS | Run by me: `5183 passed, 11 skipped`, 32 s. The limit is 60 s |
| Browser tests | PASS | Run by me: `test:e2e` `374 passed, 7 skipped`; Chrome 116 `340 passed, 2 skipped`; first release `119 passed, 3 skipped`; visual `29 passed` |
| Coverage of at least 80 % | PASS | Conductor's log: 95.71 % lines, 92.24 % branches. Not repeated by me |
| Sizes, manifest, secret scan | PASS | Conductor's logs and exit codes: manifest matches the snapshot, `no leaks found` twice. Not repeated by me |
| Acceptance criteria status per requirement | PASS, with minor finding 2 | Every R and NR of `specs/requirements.md` has a row. AC-029d is named now |
| No hardcoded visual values | PASS | `classes.test.ts` passed in my unit run. The new notice uses tokens only |
| axe 0 serious or critical | PASS | The `@a11y` tests are part of my browser runs |
| Deviations from spec listed with approver | PASS, with minor finding 4 | I counted 219 rows: 164 by the conductor, 55 by the owner, none without a name |
| CI | N/A for this gate | Not run, because the owner has not pushed. The report says so |
| `standards/coding-standards.md` | PASS | ESLint clean; no TODO or debug output in the changed source files |
| `standards/testing.md` | PASS, with finding 1 | The tests cover text written against an address only for drafts with source links |
| `standards/security.md` | **FAIL** | Model output is untrusted: finding 1 |
| `standards/git-workflow.md` | PASS, with a limit | Conventional commits on a branch; no pull request before a push |
| `standards/design-system.md` | PASS | `SampleNotice` and `FillInNotice` share one component; contrast check passed |
| `standards/accessibility.md` | PASS for the automated part | The new warning is tied to its field and announced after a change. Screen readers were not run |
| `standards/definition-of-done.md` | PASS, with a limit | "Passes in CI" and "PR approved" are met by no task, and the report says so |
| Template sections kept | PASS | All six sections are there |

## Findings

### Major: this blocks the gate

**1. major — `src/features/drafting/application/draft-jobs.ts:214-217` and `src/features/drafting/domain/text.ts:21-34`.** In a draft without source links, a model can still change where the user's own address leads.

- **Cause:** without source links, `wordsOf` sends the draft as it is and does not check the answer as a whole. `cleanDraft` accepts an address if `findAddresses` returns exactly the user's one. `findAddresses` stops at brackets and quotation marks, but the standard URL parser reads on. The rest, such as `(x)@1249763844`, is not taken for an address, so nothing becomes a gap.
- **What I saw,** through the real `adjust` job with the test provider. The user's draft was `Read https://example.com today, it is good.`

| The model writes | The user gets | `new URL()` gives the host |
|---|---|---|
| `https://example.com(x)@1249763844` | unchanged, and stored | 74.125.226.4 |
| `https://example.com'@1249763844` | unchanged, and stored | 74.125.226.4 |
| `https://example.com)@0x4a7de204/login` | unchanged, and stored | 74.125.226.4 |
| `https://example.com(x):y@1249763844` | unchanged, and stored | 74.125.226.4 |
| `https://example.com:x@1249763844` | a gap, as it should be | none |

- **More forms:** the same works with `"`, `[x]`, `<`, `>`, typographic quotation marks, and Chinese brackets and commas. For an address without `https://` it also works with `.`, `,` and `!`.
- **Why it is major:** it is the fault that review 1 rated major, against the same rule (SR-11, NR-111). The condition is more common: a link that the user typed and one press on "Shorter" or a tone. No research is needed. The code is in the first release. The report says "a changed draft keeps its addresses", which is not true here.
- **What limits it:**
  - The user's address must have no path. With a path, the server stays the same.
  - The new server must be a number or a name without a dot. A name such as `evil.com` becomes a gap.
  - A new draft is not affected, because there every address becomes a gap.
  - The result looks odd, and nothing is posted without the user.
  - Whether LinkedIn makes one link of such text was not tested.
- **Fix, test first:** apply the same guarantee to every changed draft. The simplest way is to use `withholdLinks` whenever the draft holds an address. That changes what the model gets, so the deviation "Review of 53931b7, 2" needs an update. The alternative is to separate or remove whatever touches one of the user's addresses in the answer. The made-up drafts and answers must then run through the job with and without source links, and the signs `(`, `)`, `'`, `"`, `[`, `]`, `<`, `>`, `’`, `”`, `（`, `、` followed by `@` or `:x@` must be among the cases.

### Minor: these do not block, but belong in the same round

**2. minor — `docs/reports/implementation-report.md:116, 325, 367`.** Three places contradict the rest of the report. Line 116 says that major finding 2 of the gate is open. Line 325 says that the consent wording is open and speaks of reading a post on the page. Line 367 says that the allowed LinkedIn paths are open. **Fix:** update them. For the paths, only the confirmation of `/mynetwork` and `custom-invite` is open.

**3. minor — `src/shared/config/disclosure.ts:5` with `src/shared/i18n/en/onboarding.ts:11-27`.** Two different consent texts have the same version, 2. A user of the first release agrees that Luddy "reads only the text you select or paste". If a later build has in-page mode and still version 2, that consent counts and the new text is not shown. The note of R-016 says that a changed disclosure has a new version and asks again. It does no harm today, because in-page mode cannot be released. **Fix:** give each text its own version, or add this to the blockers of in-page mode in the release check.

**4. minor — report §5, "Private pages".** The report says that entries about privacy and scope went to the owner, but the conductor accepted this one. The entry itself is honest: it says that the owner was told and has neither confirmed nor objected. It refuses more, so it is on the safe side. **Fix:** get the owner's answer, or name it as an exception in the introduction of §5. T-014 "limits" also lacks its date.

**5. minor — `docs/release/privacy-policy.md:22`.** The draft names "the page with invitations", while the code now refuses all of My Network. **Fix:** say so.

**6. minor — approved documents that no longer match.** `docs/design/ux-spec.md` (OB1, messaging page), AC-024 in `specs/requirements.md`, ADR-0006 and `architecture.md` ("Page scripts cannot read the shadow root") still have the old statements. The report lists them. **Fix:** one approved change for all of them before release.

## The findings of review 1

| Finding of review 1 | State | How I checked it |
|---|---|---|
| 1, major: address changed in a draft with source links | Closed for that path | I read the code, repeated RED and GREEN, and ran 150,000 made-up answers of my own with 57 kinds of text against the marks: every link stayed exact. The ordinary path is finding 1 above |
| 2, major: deviations without an approver | Closed | Counted by script, see the checklist and the next section |
| 3, 4, 5, 7, 8 | Closed | AC-029d is named; the consent text depends on the build; a closing bracket stays with its address; the time of the unit suite is reported and met; V5 of `asvs-l2.md` is corrected |
| 6: tests after the code | Nothing to repair | The new fix was tested first |
| 9: outdated places | Mostly closed | What is left is finding 2 |

The built first release holds the new consent text and not the old one. I searched the files of my own build.

## The owner's answer
Section 5 says that the last 49 deviations were put to the owner as six groups with recommendations, plus the list of texts, and that the answer to both questions was "OK", without an exception. I cannot see the questions. I accept the description for these reasons:

- It quotes the one word and does not claim that the owner read each entry.
- It calls the conductor an AI and not a person.
- It limits five in-page entries to the first release.
- It keeps My Network as "to be confirmed", and says that none of this approves a release.

One short answer for 157 texts and 49 deviations is weak evidence that each was read. Before a release, the owner should read at least the 18 texts in section 1 of `docs/reports/texts-for-review.md`.

## For QA and the owner
- **QA:**
  - screen readers, forced colours, Chrome's own permission prompt, the native right-click item, branded Chrome and Edge, a real Ollama, an independent ASVS check, and the first CI runs;
  - the new question when a selection meets typed text, and the sample warning, with a screen reader. For three new drafts the warning is not announced;
  - OB1 in the build of the first release, by eye. The report names a second set of pictures only for OB2 and ST4;
  - how LinkedIn's editor or a similar one makes links of text that touches an address.
- **Owner:** confirm `/mynetwork` and `custom-invite`; the open decisions in section 6 of the report; the pictures; the drafts in `docs/release`.
- **H1** stays a blocker for any release with in-page mode. The first release leaves that mode out.

## What was checked
**Run by me on 529012f,** in the two clones of the conductor: format, lint, typecheck, tokens, audit, the complete unit suite without coverage, `test:e2e`, `test:e2e:116`, `test:e2e:first-release`, `test:visual`, the RED run of the address fix, and my own probes. The probe files were removed again. 70f9342 changes documents only.

**Read:** all changes of `src` and `tests` since 9519e6f, the report, and the list of texts.

**Not run by me:** coverage, sizes, manifest, secret scan, performance, Lighthouse and nightly. For these I used the conductor's logs and exit codes. CI has never run. The RED runs of the 87 tasks exist only as text.

## Needed for a PASS
1. Finding 1 fixed test first, with the RED and GREEN runs in the report.
2. The full checks run again on the fixed commit, and finding 2 corrected in the same update.

## Risks accepted
None. A later PASS would not approve a release, a deviation or a risk either.

## History
Review 1, of 9519e6f, dated 2026-12-24: FAIL with 2 major and 7 minor findings. Its full text is in git at db34e63.

## Reviewer
`gate-reviewer`, 2026-12-29
