# Requirements — {{Product name}}

Derived from `docs/product/prd.md`, `docs/design/ux-spec.md`, `docs/architecture/*`. Every requirement has testable acceptance criteria.

## Traceability
| Req ID | PRD ref | Screen(s) | Priority | Test level (unit/integration/E2E) |
|---|---|---|---|---|
| R-001 | FR-1 / J1 | S1 | Must | E2E + unit |

## Functional requirements

### R-001 — {{Title}}
**Description:** {{The system shall …}}

**Acceptance criteria**
```gherkin
Scenario: {{happy path}}
  Given {{context}}
  When {{action}}
  Then {{observable outcome}}

Scenario: {{error / edge case}}
  Given {{context}}
  When {{action}}
  Then {{outcome}}
```

**UI states:** default · loading · empty · error · {{partial}}
**Notes:** {{business rules, validation rules, limits}}

## Non-functional requirements
| ID | Requirement | Measure | Verification |
|---|---|---|---|
| NR-001 | Accessibility WCAG 2.2 AA | axe 0 serious/critical; manual keyboard pass | CI + QA |
| NR-002 | {{Performance}} | {{LCP < 2.5 s p75}} | Lighthouse CI |
| NR-003 | {{Security}} | {{SR-x from threat model}} | {{tests / scan}} |

## Out of scope
{{Explicitly excluded items.}}
