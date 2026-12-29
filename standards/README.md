# Engineering & Design Standards

These standards apply to every app built with this workflow. Stages list the standards they must follow in `workflow/workflow.yaml` (`standards:`); `orchestrator.py next` prints them for the active stage.

| Standard | Applies from | Enforced by |
|---|---|---|
| [coding-standards.md](coding-standards.md) | specification → | lint/format/typecheck in CI, code review |
| [design-system.md](design-system.md) | design → | token lint, component review, visual regression |
| [accessibility.md](accessibility.md) | design → | axe/Lighthouse in CI, manual keyboard + screen-reader pass in QA |
| [testing.md](testing.md) | specification → | CI test job, coverage threshold |
| [security.md](security.md) | architecture → | secret scan, dependency audit, SAST, threat model review |
| [api-design.md](api-design.md) | architecture → | contract tests, API review |
| [performance.md](performance.md) | architecture → | bundle-size check, Lighthouse budget, load test where relevant |
| [git-workflow.md](git-workflow.md) | implementation → | branch protection, PR template, commit lint |
| [definition-of-done.md](definition-of-done.md) | all stages | stage gates, PR checklist |

## Precedence

1. Approved project specs (`specs/constitution.md`) — may tighten or explicitly override a standard, with the reason recorded in an ADR.
2. These standards.
3. Framework/tool defaults.

## Changing a standard

Standards change through a change proposal (`templates/change-proposal.md`) or an ADR. Never weaken a standard silently inside a feature PR.

## Severity language

- **MUST / MUST NOT** — gate-blocking. A violation fails review or CI.
- **SHOULD / SHOULD NOT** — expected; deviations need a one-line justification in the PR.
- **MAY** — optional guidance.
