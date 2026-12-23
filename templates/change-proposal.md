# Change Proposal — {{change-name}}

Save under `openspec/changes/{{change-name}}/proposal.md` (or the location OpenSpec's tooling creates).

| Field | Value |
|---|---|
| Author | {{name}} |
| Date | {{YYYY-MM-DD}} |
| Type | feature / enhancement / fix / design change / tech change |
| Status | Proposed / Approved / Rejected / Done |

## 1. Why
{{Problem or opportunity, evidence (user feedback, metrics, incidents).}}

## 2. What changes
{{Behaviour before → after.}}

## 3. Impact
| Area | Affected? | Details |
|---|---|---|
| PRD / product scope | yes/no | {{…}} |
| UX / design system | yes/no | {{screens, components, tokens}} |
| Architecture / ADRs | yes/no | {{…}} |
| Requirements / specs | yes/no | {{R-IDs added/changed/removed}} |
| Data / migrations | yes/no | {{…}} |
| Security / privacy | yes/no | {{threat model update}} |
| Standards | yes/no | {{…}} |

## 4. Route
Re-enter the workflow at: **{{product / design / architecture / specification / implementation}}**
Reason: {{earliest stage whose approved artifact must change}}

## 5. Acceptance criteria
```gherkin
Scenario: {{…}}
  Given {{…}}
  When {{…}}
  Then {{…}}
```

## 6. Tasks (draft)
- [ ] {{task}}

## 7. Risks & rollback
{{…}}

## 8. Decision
| Approver | Decision | Date |
|---|---|---|
| {{name}} | {{…}} | {{…}} |
