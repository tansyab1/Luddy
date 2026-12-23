# Git Workflow Standard

## 1. Branching (trunk-based)

- `main` is always releasable and protected: no direct pushes, PR + passing CI + ≥ 1 approval required, linear history.
- Short-lived branches (≤ 2 days), one task or a tight group of tasks from `specs/tasks.md`:
  `feat/<task-id>-short-name`, `fix/<issue>-short-name`, `chore/…`, `docs/…`, `refactor/…`.
- Use feature flags for incomplete work instead of long-running branches.

## 2. Commits — Conventional Commits

```
<type>(<optional scope>): <imperative summary, ≤ 72 chars>

<body: why the change, not what; wrap at 72>

Refs: T-012
```

Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `ci`, `build`, `style`, `revert`. Breaking changes: `feat!:` or a `BREAKING CHANGE:` footer.

- Small, atomic commits; each one builds and passes tests.
- Never commit secrets, generated build output, or local environment files.

## 3. Pull requests

- Use `.github/pull_request_template.md`. Link the task/requirement IDs.
- Target size: ≤ 400 changed lines (excluding generated files and lockfiles). Split larger work.
- Description covers: what & why, screenshots/recordings for UI changes, test evidence, risk & rollback.
- Self-review the diff before requesting review. Resolve every review thread explicitly.
- Squash-merge with a Conventional Commit title.

## 4. Review expectations

| Severity | Meaning | Action |
|---|---|---|
| Critical | Security hole, data loss, broken core journey | Block merge |
| High | Bug or significant quality issue | Fix before merge |
| Medium | Maintainability concern | Fix or ticket |
| Low / nit | Style, preference | Optional |

Reviewers check against [coding-standards.md](coding-standards.md), [testing.md](testing.md), [security.md](security.md), [design-system.md](design-system.md) and [accessibility.md](accessibility.md).

## 5. Versioning & releases

- Semantic Versioning (`MAJOR.MINOR.PATCH`). Tags `vX.Y.Z` on `main`.
- `CHANGELOG.md` in Keep a Changelog format, generated from commits where possible.
- Every release records: version, commit SHA, migration notes, rollback procedure (see `templates/deployment-report.md`).

## 6. CI required checks (minimum)

format · lint · typecheck · unit/integration tests with coverage threshold · build · secret scan · dependency audit · accessibility scan (UI) · E2E on core journeys (before release).
