## What & why
<!-- One paragraph. Link task and requirement IDs. -->
Tasks: T-___ · Requirements: R-___

## Type
- [ ] feat  - [ ] fix  - [ ] refactor  - [ ] perf  - [ ] test  - [ ] docs  - [ ] chore/ci

## Screenshots / recordings (UI changes)
<!-- Before/after at 320 and 1440 px; light/dark if applicable. -->

## Test evidence
<!-- Paste commands and summary lines, or link the CI run. "Tests pass" alone is not evidence. -->
```
$ <test command>
<summary line, coverage>
```

## Checklist (standards/definition-of-done.md)
- [ ] Tests written first (RED → GREEN) and passing; diff coverage ≥ 80%
- [ ] Format, lint, typecheck, build pass
- [ ] UI uses design tokens and DS components only; loading/empty/error states done
- [ ] Accessibility: keyboard works, labels present, axe 0 serious/critical
- [ ] Security: inputs validated, authz checked, no secrets, dependency audit clean
- [ ] Docs/ADR/API contract updated if behaviour or decisions changed
- [ ] `specs/tasks.md` status updated

## Risk & rollback
<!-- What could break, how to detect it, how to roll back. -->
