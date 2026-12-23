# Definition of Ready & Definition of Done

## Definition of Ready — a task may start when

- [ ] It traces to a requirement ID in `specs/requirements.md`.
- [ ] Acceptance criteria are testable (Given/When/Then).
- [ ] Dependencies are completed or explicitly stubbed.
- [ ] UI tasks reference the screen/component spec in `docs/design/` and the tokens they use.
- [ ] Size is ≤ 1 day of work; otherwise split.
- [ ] Open questions are answered or recorded as assumptions.

## Definition of Done — a task is done when

- [ ] Acceptance criteria met and demonstrated.
- [ ] Tests written first (RED → GREEN recorded); unit/integration (and E2E if a core journey) pass.
- [ ] Diff coverage ≥ 80%.
- [ ] Format, lint, typecheck, build pass locally and in CI.
- [ ] Follows [coding-standards.md](coding-standards.md); no TODO without an issue; no debug output.
- [ ] UI: uses DS tokens/components; all states (loading/empty/error) implemented; responsive at 320–1440; axe shows 0 serious/critical.
- [ ] Security: inputs validated, authz enforced and tested, no secrets; dependency audit clean.
- [ ] Docs updated (README, API contract, ADR if a decision was made).
- [ ] PR reviewed and approved; all threads resolved.
- [ ] `specs/tasks.md` status updated; implementation report entry added.

## Stage-level Done

A stage is done only when `python3 scripts/orchestrator.py complete <stage>` succeeds, which requires artifacts without placeholders, recorded evidence where required, and human approval where required. See `workflow/gates.md`.
