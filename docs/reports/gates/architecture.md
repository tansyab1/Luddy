# Gate report — architecture
Gate: architecture_approved  Stage: architecture  Result: PASS

Review 2, replacing review 1 (FAIL: 3 major, 9 minor). `docs/architecture/architecture.md`, `docs/architecture/threat-model.md` and ADR-0001 to ADR-0007 were re-read in full from disk and judged afresh. The PRD v0.2 and UX specification were read in full for review 1; the design-system and accessibility documents were only searched.

No blocker or major findings. All 12 earlier findings are fixed. The edits introduced five minor findings.

**PASS allows specification to start. It accepts no risk and makes no scope decision.** R1, R6, Q7, Q8, C1 and scope decision S1 still need the project owner.

## Status of review 1 findings

| Finding | Severity | Status | Evidence |
|---|---|---|---|
| 1. Settings and consent changeable from LinkedIn's process | major | Fixed | architecture §6 puts consent, mode, settings, search notice and counts in extension-origin IndexedDB, written only by the worker. No remaining text says `storage.local` is used. `SecretRecord` holds an authenticated origin, checked before each use (ADR-0003, SR-16). T24 and SR-26 added, with a Chrome 116 test |
| 2. R6 did not block beta | major | Fixed | §9, §10 and threat model §5 all block beta and public release, and cover data processing terms. The difference from the PRD is in §11 |
| 3. Effect of leaving Tavily out not stated | major | Fixed | Scope decision S1 in §10 names the three provider types, FR-14 and J3, gives four options without choosing, and says what each screen shows. Repeated in §9, §11, §12, ADR-0006 and threat model §5 |
| 4. 240 s job not tested | minor | Fixed on paper | §7.2, L8 and ADR-0002: reported as passing in both versions; planned test is now 240 s. Not rerun here |
| 5. No source for the FR-11 summary | minor | Fixed | ADR-0006 step 1 and the `summary` event in §7.1. Counts agree: 1 + 5 + 5 = 11 model calls, or 6 plus 5 searches (AR2) |
| 6. Ollama context could be exceeded silently | minor | Fixed | §7.4 budget, notice before sending, T26, SR-28. The arithmetic was checked: about 15,400 bytes fit |
| 7. "Try again" against "Check this claim" | minor | Fixed | §11 |
| 8. Wrong FR reference; undesigned marking | minor | Fixed | ADR-0006 cites FR-5; marking dropped and recorded in §11 |
| 9. FCP, TBT, Lighthouse missing | minor | Fixed | §8, with a reason where no target applies |
| 10. SR-24 tested expiry | minor | Fixed | SR-24 and §9 now list the same fields, and entries do not expire |
| 11. FR-27 missing from the contract | minor | Fixed | `panel.draft-from-findings`, `DraftIntent`, T27, SR-29 |
| 12. Cloud model behind a custom endpoint shown as local | minor | Fixed | §7.3, T25, SR-27. See finding 1 for the detection rule |

## Checklist

| Item | Result | Evidence |
|---|---|---|
| Artifacts `ok` in `orchestrator.py check architecture` | PASS | All three report `ok`; no unfilled placeholders |
| Each ranked quality attribute and NFR maps to a decision | PASS | §1: ranks 1 to 7 and NFR-1 to NFR-15 |
| ADR-0001 (stack) with alternatives | PASS | Five options. The 41 packages were checked in review 1; the new one, `lighthouse` 13.8.0, exists and was published 2026-12-09 |
| Data classified; retention and encryption defined | PASS | §6 and ADR-0003, updated consistently for IndexedDB |
| Threat model covers every trust boundary | PASS | TB1 to TB8 all have threats. 27 threats and 29 security requirements, with matching references |
| High risks mitigated or accepted by a named person | PASS for this stage | See the next section |
| Environments, observability, secrets, performance budgets | PASS | §8 and §9. Finding 5 is minor |
| Traceability | PASS | §1 and §12. FR-14 is honestly marked as fully met only if a search service ships |
| PRD and design conflicts resolved without silent scope change | PASS | §11 and S1. DL8 is assessed below |
| Templates: all sections kept | PASS | Architecture §1 to §10, threat model §1 to §5 and all ADR sections present |
| `standards/security.md` | PASS | §9 is now met by blocking beta and allowing synthetic text only; other sections map to SR-1 to SR-29 or N/A with a reason |
| `standards/api-design.md` | PASS | §7: applied to internal messages, since there is no HTTP API |
| `standards/performance.md` | PASS | §8 |
| Feasible in one implementation cycle | PASS, with risk | The edits add moderate work. The PRD's build and cut order still applies |

## High risks: why the rule is met for this stage

R1, R6, Q7, Q8 and C1 are open and **accepted by nobody**. The rule is met by avoiding exposure, not by acceptance:
- Specification and implementation use mocks and synthetic data, so none of these risks reaches a user or a third party.
- Each risk has controls, a decision owner, and a block that now applies before exposure starts, including beta for R6.
- The documents say plainly that editing `release/policy.json` is limited by a rule, not a technical barrier, and that the script does not exist yet. The workflow's deployment gate separately requires human approval.

This does not carry forward to release. If any of them is still open at deployment, that gate must judge it again.

## Departure from design line DL8

This is a tightening, and it is recorded properly. PRD FR-20 allows "on this device" only under stated conditions; it does not require the label whenever they hold. Custom local servers now use the approved DL12 wording, and the change is in §11, T25, SR-27 and ADR-0005. The cost is that people using other local servers lose the reassuring label, so the project owner should be told. Refusing Ollama through the custom option keeps Ollama usable through its own option.

## Findings

1. **minor** — `architecture.md` §7.3, SR-27. "It answers as Ollama" is not defined. KoboldCpp, an OpenAI-compatible local server, also answers `GET /api/tags` in Ollama's format (seen in its source). It would be refused and called Ollama, which affects FR-19.
   **Fix:** define the check, and test it against a server that imitates Ollama. If the server cannot be told apart, allow it with the DL12 wording instead of refusing it.

2. **minor** — `architecture.md` §7.3 and §7.4. Ollama's "too long" error is said to show E9, but the error table has no entry for it. E9 offers "Try again", which would fail again with the same text.
   **Fix:** add the entry and offer "Edit text" or a shorter version.

3. **minor** — `architecture.md` §6 and §8. `state.changed` goes only to Luddy's own pages. ux-spec §6.3 says the destination line updates at once, including in the in-page card (IP2). The `destinationId` check still stops a wrong send.
   **Fix:** say how an open card learns of a change, without sending it settings.

4. **minor** — `architecture.md` §7.4, `threat-model.md` §5. Local servers other than Ollama may still cut text silently. T26 says so, but the residual-risk table does not list it, and §11 gives no setup wording although §7.4 requires it. The S1 screen table also omits the DL12 line for custom local servers.
   **Fix:** add the residual risk, the wording and the missing line.

5. **minor** — `architecture.md` §9. The CI list omits Lighthouse, which §8 places in CI, and the nightly 240 s test from ADR-0002.
   **Fix:** add both.

## What was verified

| Claim | Result | Source |
|---|---|---|
| Brave: $5 per 1,000 requests, $5 monthly credit, card required | Confirmed | Brave pricing and help pages |
| Brave: query records kept at most 90 days | Confirmed, "subject to Brave's legal obligations" | Brave privacy notice |
| Brave: query licence for the term; end users bound in writing; only transient storage of results | Confirmed | Brave terms, updated 1 September 2026 |
| Brave error codes | Confirmed | Brave rate-limiting guide |
| Ollama `truncate` and `shift` | Fields confirmed; behaviour not run | Ollama `api/types.go` and `server/routes.go`. ADR-0005 already asks for a check on a real server |
| Lighthouse accepts `chrome-extension:` addresses | Confirmed in source; not run | Lighthouse `url-utils.js` |

Provider, Tavily, Gemini and Chrome claims were checked against official documentation in review 1.

**Not run or not checked:** the worker's Chrome experiments L1 to L8, including the `storage.local` attack and the 240 s job; any real provider, Tavily, Brave or Ollama call; LinkedIn's site; the suggested model names; installing or building the stack; and the legal meaning of any terms.

## Risks accepted
No high risk is accepted. The five minor findings do not block. Fix them before or during specification, so that acceptance criteria are written from consistent text.

## Reviewer
`gate-reviewer`, 2026-12-23
