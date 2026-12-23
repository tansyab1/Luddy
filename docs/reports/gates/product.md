# Gate report — product
Gate: product_approved  Stage: product  Result: PASS

Review 2, replacing review 1 (FAIL: 2 major, 5 minor). Reviewed in full: `docs/product/brief.md` and `docs/product/prd.md` (v0.2), against `docs/idea.md`, `workflow/gates.md`, both templates and `standards/definition-of-done.md`.

No blocker or major findings. Four minor findings remain.

## Status of review 1 findings

| # | Severity | Status | Evidence |
|---|---|---|---|
| 1. No FR required drafts inside LinkedIn | major | Fixed | PRD §4 FR-28 (Must; J1, J2) requires drafts, states and actions in the page next to the composer, tested on fixtures without the side panel opening. §3, §7, A1 and brief §7 agree |
| 2. Activation not computable | major | Fixed | PRD §6 defines the on-device `activated_within_24h` flag and how testers who send no summary count. G1, FR-25, FR-26 and brief §6 agree |
| 3. S4 cited for generic comments | minor | Fixed | Brief §2 cites S4 for automated comments only; the generic-comments point is a labelled assumption |
| 4. FR-5 needed real model calls | minor | Fixed | FR-5 acceptance uses mocks. The 90% rubric is in §6 only, and a local model is allowed |
| 5. Unsourced "rewritten in December 2026" | minor | Fixed | PRD §9 quotes the page's "Last updated: 2 weeks ago" with the read date |
| 6. Gemini business-use wording omitted | minor | Fixed | Quoted in PRD §8; Q7 is open, owned by the project owner, with Gemini left out if unresolved at release. The quote matches the live page read in review 1 |
| 7. FR-16 disclosure incomplete | minor | Fixed | FR-16 (d) and (e) cover names in text and 18+; NFR-9 and A8 are consistent with it |

## Checklist

| Item | Result | Evidence |
|---|---|---|
| Artifacts `ok` in `orchestrator.py check product` | PASS | Re-run: both `ok` |
| Problem and personas grounded in evidence or explicit assumptions | PASS | Brief §2 and §3; R9 plans interviews |
| Every journey has a priority and maps to FR IDs | PASS | PRD §3: J1–J5 all Must. The table matches the Journey column for all 28 FRs, including FR-28 |
| FRs cover the idea's journeys and constraints | PASS | In-page suggestions FR-28; research FR-11 to FR-15; providers FR-19; voice FR-22. Private messages are excluded as an assumption for the project owner to confirm (Q4) |
| NFRs cover performance, accessibility (WCAG 2.2 AA), security/privacy, availability | PASS | NFR-1 to NFR-3; NFR-4; NFR-5 to NFR-9; NFR-11 |
| MVP boundary and non-goals explicit; risks have owners | PASS | Brief §7; PRD §2; every row in the PRD §9 register has an owner |
| Success metrics measurable with targets | PASS | PRD §6: each metric has a definition, target and data source. "Weekly active" needs a definition (finding 2) |
| Requirements testable | PASS | All 28 FRs have an observable outcome that can be checked with fixtures or mocks |
| MVP feasible in one implementation cycle | PASS | 26 Must FRs is large; PRD §7 gives a build order including FR-28 and a cut order. Judgement, not measured |
| Templates: all sections kept | PASS | Brief §1–8 plus §9 Sources; PRD §1–10 |
| No placeholders or vague filler | PASS | Search for placeholder braces, "TBD", "as needed" and "etc." found nothing |
| Standard: `definition-of-done.md` | PASS | Assumptions and the open question recorded with owners (§9); dependencies identified (§8) and mocked (NFR-13); 80% diff coverage (NFR-13); axe and 320 px (NFR-4); UI states (FR-23, FR-28); input validation (NFR-7). Task-level items are N/A: no tasks or code exist yet |
| Approval not claimed | PASS | PRD §10 is pending |

## Source checks
Live pages were read in review 1 on 2026-12-23 and not fetched again.

- **Confirmed:** S1, S2, S4, S6, S7, S8, S16, S21 and S24; search prices in S10 and S11; the cited terms in S22; the extension-origin setting in S23.
- **Could not check:** S5 (HTTP 403).
- **Not checked:** S3, S9, S12–S15, S17–S20, S25, S26; Anthropic browser-access claims in S11; Ollama cloud and web-search pages in S23.

## Findings

1. **minor** — Brief §8 R1 asks for the project owner's acceptance of LinkedIn account risk "before public release"; PRD §7 and §9 R1 require it before beta. Present in v0.1 and missed in review 1.
   **Fix:** change the brief to "before beta".
2. **minor** — PRD §6 north star. "Weekly active tester" is not defined, and the median depends on it.
   **Fix:** define it, for example as a tester with at least one set or research result in that week.
3. **minor** — PRD §4. That research results appear in the side panel is stated only in A2 and brief §7, not in an FR.
   **Fix:** state the surface in FR-11 once A2 is confirmed at design review.
4. **minor** — PRD FR-25. The install time is now stored on the device but is not in the list of data the user can view and delete individually. "Delete all" does cover it.
   **Fix:** add it to FR-25.

## Risks accepted
The four minor findings do not block. Finding 1 should be corrected before any beta; until then the stricter PRD wording should be followed.

Still open for the project owner, and not accepted by this review: R1 (LinkedIn account restriction, residual high) before beta, R6 (legal basis for sending third-party data) before public release, and Q7 (Gemini terms) before Gemini ships.

## Reviewer
`gate-reviewer`, 2026-12-23
