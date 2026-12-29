# Project Constitution — {{Product name}}

Non-negotiable engineering principles for this project. Inherits `standards/`; overrides below must cite an ADR.

## 1. Principles
1. Spec-driven: no code without an approved requirement and task.
2. Test-first: RED → GREEN → REFACTOR for every task (`standards/testing.md`).
3. Design-system-only UI: tokens and DS components (`standards/design-system.md`).
4. Accessible by default: WCAG 2.2 AA (`standards/accessibility.md`).
5. Secure by default: `standards/security.md`, ASVS L{{1/2}}.
6. Simplicity: smallest solution that meets the spec; no speculative abstractions.
7. {{Project-specific principle}}

## 2. Stack & tooling (exact commands)
| Check | Command |
|---|---|
| Install | {{pnpm install / uv sync}} |
| Format | {{…}} |
| Lint | {{…}} |
| Typecheck | {{…}} |
| Unit/integration tests | {{…}} |
| Coverage (≥ 80% diff) | {{…}} |
| E2E | {{…}} |
| Accessibility scan | {{…}} |
| Build | {{…}} |
| Token build | {{e.g. pnpm tokens:build}} |

## 3. Quality thresholds
- Coverage: ≥ {{80}}% diff coverage.
- Performance budgets: {{from standards/performance.md or overrides}}.
- Accessibility: axe 0 serious/critical; Lighthouse a11y ≥ 95.
- Dependency audit: 0 critical/high at release.

## 4. Overrides of standards
| Standard section | Override | ADR |
|---|---|---|
| {{none}} | {{—}} | {{—}} |
