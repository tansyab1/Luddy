# Architecture — {{Product name}}

| Field | Value |
|---|---|
| Owner (architect) | {{name}} |
| Status | Draft / In review / Approved |
| Inputs | PRD, UX spec, design system |
| ADRs | `docs/architecture/adr/` |

## 1. Context & drivers
- Key requirements: {{FR/NFR IDs that shape the architecture}}
- Constraints: {{budget, team skills, hosting, compliance}}
- Quality attributes ranked: {{e.g. 1. security 2. time-to-market 3. performance}}

## 2. System context (C4 level 1)
```mermaid
flowchart LR
  user([{{User}}]) --> app[{{App}}]
  app --> ext1[({{External service}})]
```

## 3. Containers (C4 level 2)
| Container | Technology | Responsibility | Data owned |
|---|---|---|---|
| {{Web app}} | {{Next.js / …}} | {{UI, SSR}} | — |
| {{API}} | {{…}} | {{…}} | {{…}} |
| {{Database}} | {{Postgres / …}} | {{…}} | {{…}} |

## 4. Tech stack decisions
| Concern | Choice | Alternatives considered | ADR |
|---|---|---|---|
| Frontend | {{default: Next.js App Router + React 19 + TypeScript + Tailwind v4 + shadcn/ui + Inter}} | {{…}} | ADR-0001 |
| Backend | {{…}} | {{…}} | ADR-0001 |
| Data | {{…}} | {{…}} | {{…}} |
| Auth | {{OIDC provider}} | {{…}} | {{…}} |
| Hosting/CI | {{…}} | {{…}} | {{…}} |
| Design tokens pipeline | {{design/tokens.json → shadcn :root/.dark CSS variables (OKLCH)}} | {{…}} | {{…}} |

## 5. Code structure
```
{{feature-based layout, e.g.
src/
  features/<feature>/{ui,application,domain,infrastructure}
  shared/{ui (DS components), lib, config}
}}
```

## 6. Data model
{{ER diagram or entity list with key fields, relationships, indexes, retention.}}

| Data | Classification (public/internal/personal/sensitive) | Storage | Encryption | Retention |
|---|---|---|---|---|
| {{users}} | personal | {{db}} | at rest + TLS | {{policy}} |

## 7. API surface
{{Contract location (e.g. `specs/api/openapi.yaml`), main resources, auth scheme. Follows `standards/api-design.md`.}}

## 8. Cross-cutting concerns
- AuthN/AuthZ: {{model, roles, policy enforcement point}}
- Error handling & logging: {{structured logs, correlation IDs}}
- Observability: {{metrics, traces, dashboards, alerts}}
- Configuration & secrets: {{env validation, secret manager}}
- i18n/l10n: {{approach}}
- Performance budgets: {{from standards/performance.md, adjusted}}

## 9. Environments & deployment
| Env | Purpose | URL | Deploy trigger | Data |
|---|---|---|---|---|
| local | dev | localhost | — | seed |
| staging | pre-release verification | {{…}} | merge to main | synthetic |
| production | users | {{…}} | manual approval | real |

## 10. Risks & technical debt
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| {{item}} | {{L/M/H}} | {{L/M/H}} | {{plan}} |
