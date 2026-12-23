# Gate Validation

A stage completes only when `python3 scripts/orchestrator.py complete <stage>` succeeds. The orchestrator enforces the mechanical part; the checklists below are the quality part, reviewed with `/stage-gate` and by the human approver.

## Mechanical rules (enforced by the orchestrator)

| Rule | Enforcement |
|---|---|
| Stage is the current stage and dependencies are completed | `complete` refuses otherwise |
| Artifacts exist, are non-empty, contain no `{{placeholder}}`, JSON parses, directories contain `.md` files | `check`, `approve`, `complete` |
| Human approval recorded (`approved_by`, `approved_at`) where `approval: human` | `complete` refuses otherwise |
| Human approval only from an interactive terminal, with typed confirmation | `approve` / `unblock` refuse otherwise |
| Auto approval only in autopilot, for stages in `auto_approve_stages` and not in `human_only_stages`, with a gate report inside the repo containing `Stage: <stage> … Result: PASS` and no placeholders | `auto-approve` refuses otherwise; recorded as `approved_by: auto:<reviewer>`, `approval_type: auto`, `gate_report` |
| Evidence text required where `evidence_required: true` | `complete --evidence` |
| Retry limit → blocked stage | `fail`, `unblock` |

## Summary

| Gate | Stage | Approval (manual mode) | Approval (autopilot default) | Evidence required |
|---|---|---|---|---|
| intake_complete | intake | – | – | No |
| product_approved | product | human | gate-reviewer PASS → auto | No |
| design_approved | design | human | gate-reviewer PASS → auto | No |
| architecture_approved | architecture | human | gate-reviewer PASS → auto | No |
| spec_approved | specification | human | gate-reviewer PASS → auto | No |
| implementation_passed | implementation | – | gate-reviewer PASS (no approval) | Yes |
| qa_passed | qa | human | gate-reviewer PASS → auto | Yes |
| deployment_verified | deployment | human | **human** | Yes |
| change_approved | maintenance | human | **human** | No |

## Quality checklists

### intake_complete
- [ ] Concept, users, problem, journeys, constraints and success metrics are specific (no placeholders, no "TBD").

### product_approved
- [ ] Problem and personas grounded in evidence or explicit assumptions.
- [ ] Every journey (J-ID) has priority and maps to FR IDs.
- [ ] NFRs cover performance, accessibility (WCAG 2.2 AA), security/privacy, availability.
- [ ] MVP boundary and non-goals explicit; risks have owners.
- [ ] Success metrics measurable with targets.

### design_approved
- [ ] Specific style direction, references, brand attributes, anti-goals recorded.
- [ ] Default stack used (shadcn/ui + Inter + Lucide) unless the idea overrides it; the shadcn theme is customised (primary, ring, charts, radius), not the untouched neutral default; asset licence table complete.
- [ ] Every journey has a flow and every screen has default/loading/empty/error states.
- [ ] `design/tokens.json` valid DTCG, primitive → semantic tiers, light/dark as scoped.
- [ ] Contrast measured for all semantic pairs; all meet AA.
- [ ] Type scale (≤ 2 families), spacing scale, grid, motion + reduced motion defined.
- [ ] Component inventory covers MVP with states, variants and APG pattern.
- [ ] Responsive behaviour at 320/768/1024/1440 defined for key screens.
- [ ] Design checklist in `standards/design-system.md` §11 passes.

### architecture_approved
- [ ] Each ranked quality attribute and NFR maps to a decision.
- [ ] ADR-0001 (stack) with alternatives considered.
- [ ] Data classified; retention and encryption defined.
- [ ] Threat model covers every trust boundary; high risks mitigated or accepted by a named person.
- [ ] Environments, observability, secrets handling and performance budgets defined.

### spec_approved
- [ ] Constitution lists exact tooling commands and thresholds.
- [ ] Every PRD FR maps to ≥ 1 requirement with Gherkin criteria (happy + error path).
- [ ] Every requirement maps to ≥ 1 task; tasks meet Definition of Ready; dependencies acyclic.
- [ ] Plan includes M0 foundations: CI, tokens pipeline, DS primitives, env validation.
- [ ] API contract location defined if an API exists.

### implementation_passed
- [ ] All planned tasks `done`, each with RED and GREEN evidence.
- [ ] Format, lint, typecheck, tests, coverage (≥ 80% diff), build, secret scan, dependency audit — **actually run**, output quoted or CI URL given.
- [ ] Acceptance criteria status per requirement.
- [ ] No hardcoded visual values; DS conformance noted; axe 0 serious/critical.
- [ ] Deviations from spec listed with approver.

### qa_passed
- [ ] Every requirement and journey verified with evidence.
- [ ] DS/visual, responsive, accessibility (automated + keyboard + screen reader), performance and security sections completed.
- [ ] Defects triaged with severity; **zero open blocker/critical**.
- [ ] Product owner sign-off recorded.

### deployment_verified
- [ ] Pre-deployment checklist complete (QA passed, changelog, migrations, secrets, backups, monitoring, rollback rehearsed).
- [ ] Staging verified: health, smoke, headers, logs.
- [ ] Production deployed only after explicit approval; post-deploy metrics observed.
- [ ] Rollback procedure concrete (trigger, steps, data, time). Runbook complete.

### change_approved
- [ ] Proposal states why (evidence), what changes, impact table, route, acceptance criteria.
- [ ] Route is the earliest affected stage.

## Evidence format
Every report includes, for each check: command/check performed · result (pass / fail / **not run** + reason) · output summary or log/CI location · unresolved risks · reviewer and date where applicable.

Never infer a pass from artifact existence alone for implementation, QA or deployment.
