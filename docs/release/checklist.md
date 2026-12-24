# Release checklist

> **Draft. It needs the project owner's and legal review.** An empty box means: not done. This list approves nothing. Approvals stand only in `release/policy.json`, and only the project owner writes them.

## Scope of the first release

Side panel only (`LUDDY_IN_PAGE=off`): the owner decided this on 2026-12-24. It is a decision about scope, not an approval to release. Gemini and search services stay out as long as their decisions are open.

## Decisions

| ID | Question | Needed for the first release | State |
|---|---|---|---|
| R1 | Does the owner accept that LinkedIn may restrict users' accounts? | Yes | Open |
| R6 | What is the legal basis for other people's data, and are the terms of each provider settled? | Yes | Open |
| Q7 | Do Google's terms for Gemini fit? | No, Gemini is left out | Open |
| Q8 | Which search service may be used, and under which terms? | No, it is left out | Open |
| C1 | Does the page adapter fit LinkedIn's real pages? | No, in-page mode is left out | Open |
| S1 | Is Research good enough without a search service of its own? | Yes, it changes what users get | Open |
| Policy | At which address is the privacy policy published? | Yes | Open |
| Text | May the consent text differ in a build without in-page mode? See `docs/reports/implementation-report.md` §6 | Yes, its first point describes something this build cannot do | Open |

## Before a package

- [ ] The privacy policy and the store texts were reviewed, their gaps filled, and the policy published
- [ ] The owner set up the two controls in `release/README.md`: required review, and a store account that only the owner can use
- [ ] The owner entered the decisions in `release/policy.json` and committed them
- [ ] CI passed on the commit, with the job for the first release
- [ ] `pnpm verify` passed on a clean checkout
- [ ] `pnpm test:e2e:first-release` passed
- [ ] `node scripts/probe-context-menu.mjs` passed after `pnpm build`: the native right-click item
- [ ] The checks by hand of `specs/requirements.md` ("Checks not run by the automated suite") were done, among them Chrome's own permission prompt, a screen reader, and one real provider with the owner's key
- [ ] The two evaluations in `tests/evaluation` were run with a real model, or the release notes say that they were not
- [ ] `CHANGELOG.md` and the version in `package.json` are right

## The package

- [ ] `pnpm check:release --channel beta` ends without a problem
- [ ] `pnpm release:package --channel beta` made the file. Write down the commit and the SHA-256 that it printed
- [ ] The file was installed by hand in a new Chrome profile. Setup, one draft and "Delete everything" work
- [ ] The texts in the panel fit the build: no Gemini, no Tavily, no in-page mode

For a public release the same steps apply with `--channel public`. An approval for the beta does not count for it.

## After it

- [ ] Keep the file, its SHA-256 and the commit together
- [ ] Watch for the signals in `docs/release/runbook.md`

Nobody has done any of these steps for a release yet.
