<!-- master-ai-app-workflow -->
# Master Workflow Instructions

Before doing app-development work, read:
- `workflow/MASTER.md`
- `workflow/workflow.yaml`
- `workflow/gates.md`
- `python3 scripts/orchestrator.py status` and `python3 scripts/orchestrator.py next`

## Non-negotiable orchestration rules

1. Work only on the active stage shown by `orchestrator.py status`.
2. Verify all `depends_on` stages are completed (and approved where required) before starting.
3. Use the stage's named framework/skill as the owner; do not duplicate another stage's work.
4. Start every artifact from its template in `templates/` and replace every `{{…}}` placeholder.
5. Follow every standard listed for the stage (`next` prints them; index in `standards/README.md`).
6. Validate the gate with real evidence: `orchestrator.py check`, test/command output, review findings. Run `/stage-gate` before asking for approval.
7. Never mark a gate passed because a plan was written or a test was "expected" to pass. Report not-run checks as not run.
8. On failure, run `orchestrator.py fail <stage> --reason …`, stop advancement and propose the smallest corrective action.
9. Preserve approved artifacts. Change them only through an approved change proposal (maintenance → `route`).
10. **Never run `approve`, `unblock` or `init --force`, never edit `workflow/state.json` or `workflow/workflow.yaml`, never claim a human approved something.**
11. Approval routes come from `automation` in `workflow/workflow.yaml` (shown as "Approval route" by `next`):
    - **auto** (autopilot, stage in `auto_approve_stages`): only after the independent `gate-reviewer` subagent writes a `Result: PASS` report, via `orchestrator.py auto-approve <stage> --reviewer gate-reviewer --report docs/reports/gates/<stage>.md`. Never write or edit a gate report yourself to obtain a PASS.
    - **HUMAN** (`human_only_stages`, default deployment and maintenance, or `mode: manual`): stop and ask the user to run `approve` in their own terminal.
12. Never expose, copy or commit secrets. Do not deploy, migrate production data or incur costs without explicit user authorization.

## Ownership

- BMAD: discovery, product brief/PRD (analyst, PM), UX + design system (UX designer), architecture + threat model (architect).
- Spec Kit: constitution, requirements, plan, task decomposition.
- Superpowers: engineering workflow, TDD, implementation, debugging.
- gstack: independent product/code/design/accessibility/browser QA and release review.
- CI/CD: build, staging, deployment, verification, rollback readiness.
- OpenSpec: changes to an existing product and spec/task archive.
- ECC: optional cross-cutting infrastructure only; no duplicate lifecycle orchestration.

## Design & code quality

- Default design system: **shadcn/ui** (Radix + Tailwind v4, OKLCH CSS variables) with **Inter** and Lucide icons, all open-licensed (`standards/design-system.md` §0). Only open-licensed assets.
- UI uses only design tokens from `design/tokens.json` (shadcn variables) and DS components; every screen has loading/empty/error states; WCAG 2.2 AA.
- Code follows `standards/coding-standards.md`, TDD per `standards/testing.md`, security per `standards/security.md`, git per `standards/git-workflow.md`.
- A task is done only when it meets `standards/definition-of-done.md`.

## Execution

For the active stage:
- inspect the repository and installed skills/commands first; use the framework's actual commands, not invented ones;
- if a framework is unavailable, say so and produce the equivalent documented artifacts from the templates;
- keep changes focused and run relevant checks;
- advance state only through `orchestrator.py complete` after artifacts and evidence are verified.

To build an app from an idea, use `/build-app <idea>` — the autopilot conductor dispatches the stage subagents in `.claude/agents/` (product-manager, ux-designer, architect, spec-author, implementer, qa-engineer, gate-reviewer) and stops at human-only gates. For changes after release, use `/change-request`. Do not start implementation before product, design, architecture and specification gates have passed.
