# Technical Plan — {{Product name}}

## 1. Approach
{{How the architecture will be realised for this release; key patterns.}}

## 2. Milestones
| Milestone | Scope (requirement IDs) | Exit criteria |
|---|---|---|
| M0 Foundations | repo, CI, tokens pipeline, DS primitives, auth skeleton | CI green; tokens compiled; Button/Input built + tested |
| M1 {{…}} | R-001, R-002 | {{acceptance criteria pass}} |

## 3. Foundations checklist (M0)
- [ ] Repo scaffold, formatter, linter, typecheck, test runner configured per constitution.
- [ ] CI pipeline (from `templates/ci/github-actions-app.yml`) with required checks.
- [ ] `pnpm dlx shadcn@latest init` (Tailwind v4, CSS variables) + Inter via `next/font` as `--font-sans`.
- [ ] `design/tokens.json` → `:root`/`.dark` shadcn variables in `app/globals.css` (build script, checked in CI).
- [ ] DS primitives: {{list}} with stories/tests and visual snapshots.
- [ ] Env config validation; `.env.example`.
- [ ] Error handling, logging, health endpoints.
- [ ] Secret scan + dependency audit in CI.

## 4. Data & migrations
{{Schema creation, migration tool, seed data, rollback approach.}}

## 5. API contract
{{Location and generation flow (types/clients).}}

## 6. Test strategy
{{Per layer; tools; fixtures/factories; E2E journeys list mapped to J-IDs.}}

## 7. Risks & spikes
| Risk / unknown | Spike task | Timebox |
|---|---|---|
| {{…}} | T-{{nnn}} | {{½ day}} |
