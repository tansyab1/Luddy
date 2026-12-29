# Testing Standard

## 1. TDD is the default

For every task in implementation:

1. **RED** — write a failing test that expresses the acceptance criterion. Run it; confirm it fails for the right reason.
2. **GREEN** — write the minimal code to pass.
3. **REFACTOR** — clean up with tests green.

Record the RED and GREEN runs in the implementation report for each task (command + result). Bug fixes start with a test that reproduces the bug.

## 2. Test pyramid

| Layer | Scope | Share | Speed target |
|---|---|---|---|
| Unit | Pure functions, domain logic, hooks, utilities | ~70% | < 10 ms each |
| Integration | Module + real collaborators (DB via test container, HTTP handlers, repositories) | ~20% | < 1 s each |
| E2E | Critical user journeys through the real UI/API | ~10% (one per core PRD journey minimum) | suite < 10 min |
| Visual regression | DS components + key screens at 320/768/1024/1440 | as needed | — |
| Contract | API provider/consumer schemas | per public API | — |

## 3. Coverage

- **≥ 80% line and branch coverage** on new/changed code (diff coverage), enforced in CI.
- 100% on domain logic for money, permissions, data deletion and security-sensitive paths.
- Coverage is a floor, not a goal: assertions must check behaviour, not just execute lines.

## 4. Writing good tests

- Arrange–Act–Assert structure; one behaviour per test.
- Names describe behaviour: `returns_empty_list_when_no_invoices_match`, `rejects login after 5 failed attempts`.
- Test public behaviour, not implementation details. UI tests query by role/label (Testing Library), not CSS selectors.
- Deterministic: no real network, clock or randomness without control (fake timers, seeded RNG, MSW/test servers). No `sleep`-based waits; use explicit conditions.
- Independent: each test sets up its own data; no ordering dependencies.
- Mock only at boundaries you don't own (third-party APIs, email, payments). Don't mock the unit under test.
- Test data via factories/builders, not giant shared fixtures.

## 5. What every feature needs

- [ ] Unit tests for domain rules and edge cases (empty, max, invalid, boundary values).
- [ ] Integration test for each new endpoint/repository/queue handler, including error paths (4xx/5xx, timeouts).
- [ ] E2E test if it adds/changes a core journey.
- [ ] Accessibility assertion (axe) for new screens/components.
- [ ] Regression test for every fixed bug.

## 6. Flaky tests

- A flaky test is a bug. Quarantine (tagged, tracked issue, owner) within 24 h; fix or delete within 1 week.
- Never "retry until green" in CI without a tracked quarantine.

## 7. Evidence rules (gate-relevant)

- Reports MUST quote the exact command, the summary line (e.g. `142 passed, 0 failed`) and coverage numbers, or point to the CI run URL/log.
- "Tests pass" without output is not evidence. Not-run checks are reported as **not run** with a reason.
