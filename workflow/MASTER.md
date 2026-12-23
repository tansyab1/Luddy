# Master Workflow

## Purpose
Single source of truth for stage order, ownership, artifacts, approvals and state. Frameworks are workers, not independent orchestrators. Stage configuration lives in `workflow/workflow.yaml`; state in `workflow/state.json` (written only by `scripts/orchestrator.py`).

## Lifecycle

```mermaid
flowchart LR
  I[0 Intake] --> P[1 Product<br/>BMAD]
  P --> D[2 Design & DS<br/>BMAD UX]
  D --> A[3 Architecture<br/>BMAD Architect]
  A --> S[4 Specification<br/>Spec Kit]
  S --> M[5 Implementation<br/>Superpowers TDD]
  M --> Q[6 QA<br/>gstack]
  Q --> R[7 Deployment<br/>CI/CD]
  R --> C[8 Maintenance<br/>OpenSpec]
  C -. approved change .-> P & D & A & S & M
  classDef human fill:#fde68a,stroke:#92400e;
  class P,D,A,S,Q,R,C human;
```

Yellow = approval gate. Every stage: read `orchestrator.py next` → follow listed standards → fill templates → `check` → gate review → approval (auto or human, see below) → `complete`.

## Autopilot (default)

`/build-app <idea>` runs the whole lifecycle with subagents (`.claude/agents/`):

```mermaid
sequenceDiagram
  participant U as User
  participant C as Conductor (/build-app)
  participant W as Stage subagent
  participant G as gate-reviewer
  participant O as orchestrator.py
  U->>C: /build-app "idea"
  C->>O: init / start (intake)
  loop each stage until a human-only gate
    C->>O: next
    C->>W: brief + templates + standards (+ previous findings)
    W-->>C: artifacts written
    C->>O: check <stage>
    C->>G: review <stage>
    G-->>C: docs/reports/gates/<stage>.md (PASS/FAIL)
    alt FAIL
      C->>O: fail <stage> (blocks after max_retries)
    else PASS
      C->>O: auto-approve (if auto route) + complete --evidence
    end
  end
  C-->>U: report + next human action (e.g. approve deployment)
```

| Stage | Subagent | Approval route (default) |
|---|---|---|
| product | product-manager | auto (gate-reviewer PASS) |
| design | ux-designer | auto |
| architecture | architect | auto |
| specification | spec-author | auto |
| implementation | implementer (task waves) | none — evidence + gate review |
| qa | qa-engineer | auto |
| deployment | — | **human** (`approve deployment`) |
| maintenance | (OpenSpec via /change-request) | **human** |

Configure in `workflow/workflow.yaml` → `automation` (human-owned; the agent may not edit it). `mode: manual` turns every approval gate back into a human gate. `auto-approve` refuses unless autopilot is on, the stage is listed, it is not human-only, artifacts pass, and a gate report inside the repo says `Stage: <stage> … Result: PASS`.

### Stage 0 — Intake
- Capture concept, users, problem, journeys, platforms, brand feel, constraints, success metrics, monetization, out of scope, open questions.
- Output: `docs/idea.md` (template `templates/idea.md`). No code.

### Stage 1 — Product (BMAD analyst + PM)
- Research users/competitors; resolve unknowns with the user; define MVP boundary, non-goals and risks.
- Outputs: `docs/product/brief.md`, `docs/product/prd.md` (FR/NFR IDs, journeys J-IDs, metrics).
- Gate `product_approved` — human approves scope.

### Stage 2 — Design & design system (BMAD UX designer)
- Pick a specific style direction, references, brand attributes, anti-goals (`standards/design-system.md` §1).
- IA, user flows per journey, screen inventory with **all states**, responsive behaviour.
- Design system: three-tier tokens in `design/tokens.json` (DTCG), type/spacing/grid/motion, component inventory with states and a11y patterns.
- Accessibility plan: contrast table, focus, keyboard map, landmarks (`standards/accessibility.md`).
- Optional: mirror tokens as Figma variables and build key screens in Figma; JSON stays source of truth.
- Outputs: `docs/design/ux-spec.md`, `docs/design/design-system.md`, `docs/design/accessibility.md`, `design/tokens.json`.
- Gate `design_approved` — human approves UX and visual direction.

### Stage 3 — Architecture (BMAD architect)
- C4 context/containers, stack decisions (ADR-0001), code structure, data model + classification, API surface, cross-cutting concerns, environments, performance budgets.
- Threat model (STRIDE per trust boundary) → security requirements.
- Outputs: `docs/architecture/architecture.md`, `docs/architecture/threat-model.md`, `docs/architecture/adr/*.md`.
- Gate `architecture_approved` — human approves.

### Stage 4 — Specification (Spec Kit)
- Constitution: principles + **exact** tooling commands + thresholds (inherits `standards/`).
- Requirements with Gherkin acceptance criteria and traceability to PRD and screens.
- Plan with M0 foundations (CI, tokens pipeline, DS primitives) then feature milestones.
- Dependency-ordered tasks meeting the Definition of Ready.
- Outputs: `specs/constitution.md`, `specs/requirements.md`, `specs/plan.md`, `specs/tasks.md`.
- Gate `spec_approved` — human approves.

### Stage 5 — Implementation (Superpowers)
- Task-by-task in dependency order; TDD RED → GREEN → REFACTOR with evidence.
- UI only via DS tokens/components; all states; responsive; axe clean.
- Short-lived branches, Conventional Commits, PR template (`standards/git-workflow.md`).
- Output: code, tests, `docs/reports/implementation-report.md` with real check output.
- Gate `implementation_passed` — evidence required.

### Stage 6 — QA (gstack)
- Functional verification vs requirements; product review vs PRD/UX; DS/visual review; accessibility (automated + manual); performance budgets; security review.
- Output: `docs/reports/qa-report.md`. Gate `qa_passed` — zero open blocker/critical; human accepts the release candidate.

### Stage 7 — Deployment (CI/CD)
- Staging first: deploy, migrations, health, smoke, headers, logs. Production only after explicit human approval.
- Outputs: `docs/reports/deployment-report.md`, `docs/runbook.md`. Gate `deployment_verified`.

### Stage 8 — Maintenance (OpenSpec)
- Each change gets `openspec/changes/<name>/proposal.md` with impact and route.
- After human approval: `orchestrator.py route <stage> --change <name>` reopens the earliest affected stage and resets downstream stages (new cycle). Archive the change when the cycle completes.

## Roles (RACI)

| Stage | Responsible (agent/framework) | Accountable (human) | Consulted | Informed |
|---|---|---|---|---|
| Product | BMAD analyst/PM | Product owner | Users, stakeholders | Team |
| Design | BMAD UX | Product owner / design lead | Users (usability test) | Team |
| Architecture | BMAD architect | Tech lead | Security | Team |
| Specification | Spec Kit | Product owner + tech lead | QA | Team |
| Implementation | Superpowers | Tech lead | Design, QA | PO |
| QA | gstack | Product owner | Dev | Team |
| Deployment | CI/CD | Release owner | Ops | Stakeholders |
| Maintenance | OpenSpec | Product owner | Tech lead, design | Team |

## Cross-cutting (ECC)
Agent configuration, coding conventions, hooks, memory, security checks, productivity tools. ECC must not restart the lifecycle or duplicate BMAD/Spec Kit planning.

## Standards
`standards/` applies to every stage (see `standards/README.md`). A project may tighten or override a standard only in `specs/constitution.md` with an ADR.

## Failure / retry
- A failed gate blocks all downstream stages. Record it: `orchestrator.py fail <stage> --reason "…"`.
- Fix within the current stage and re-run checks. After `policy.max_retries` (default 3) the stage becomes **blocked** until a human runs `unblock`.
- Preserve logs and state. Never fabricate successful checks.

## Parallel work
Parallelise only tasks marked `[P]` with no shared files. Integrate and run the full suite before QA. Never parallelise approvals or production deployment.

## Human-only actions
`approve`, `unblock`, `init --force`, editing `workflow/workflow.yaml`, and any deployment, production data migration or paid resource. The orchestrator refuses `approve`/`unblock` without an interactive terminal, and `.claude/settings.json` denies them to the agent.
