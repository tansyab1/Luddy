# Tasks — {{Product name}}

Ordered by dependency. Each task meets the Definition of Ready (`standards/definition-of-done.md`). `[P]` = can run in parallel (no shared files with other `[P]` tasks in the same group).

Status legend: `todo` · `in-progress` · `review` · `done` · `blocked`

| ID | Task | Req | Depends on | Files / area | Size | Parallel | Status |
|---|---|---|---|---|---|---|---|
| T-001 | {{Scaffold repo + tooling per constitution}} | — | — | root | S | | todo |
| T-002 | {{CI pipeline with required checks}} | — | T-001 | .github/ | S | | todo |
| T-003 | {{Tokens build pipeline}} | NR-001 | T-001 | design/, styles/ | S | [P] | todo |
| T-004 | {{DS primitive: Button (all states)}} | NR-001 | T-003 | shared/ui/button | S | [P] | todo |
| T-0nn | {{Feature task}} | R-001 | {{…}} | features/{{x}} | M | | todo |

## Task detail

### T-0nn — {{Title}}
- Requirement: R-{{nnn}}
- Acceptance: {{copy Gherkin or reference}}
- Tests first: {{test names to write}}
- Design refs: {{screen/component IDs, tokens}}
- Done when: DoD checklist complete
