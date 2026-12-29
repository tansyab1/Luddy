# UX Specification — {{Product name}}

| Field | Value |
|---|---|
| Owner (UX) | {{name}} |
| Status | Draft / In review / Approved |
| Inputs | `docs/product/prd.md` |
| Design files | {{Figma/Penpot link or "code-first"}} |

## 1. UX principles
{{3–5 principles derived from brand attributes, e.g. "Show the next step, never a dead end".}}

## 2. Information architecture
```
{{Sitemap / navigation tree}}
```

## 3. User flows
For each PRD journey: happy path + key alternative/error paths.

### J1 — {{journey name}}
```mermaid
flowchart LR
  A[{{Entry}}] --> B[{{Step}}] --> C{ {{Decision}} }
  C -->|ok| D[{{Success}}]
  C -->|error| E[{{Recovery}}]
```

## 4. Screen inventory
| Screen ID | Name | Journeys | Primary action | States designed (default/loading/empty/error/partial) | Breakpoints |
|---|---|---|---|---|---|
| S1 | {{name}} | J1 | {{action}} | {{✓ ✓ ✓ ✓ ✓}} | 320 / 768 / 1024 / 1440 |

## 5. Screen specs
### S1 — {{name}}
- Purpose: {{…}}
- Layout: {{grid, regions, hierarchy — what the eye sees first, second, third}}
- Components used: {{from DS inventory}}
- Content: {{headings, microcopy, empty-state copy, error copy}}
- Interactions: {{hover/focus/press, transitions, validation timing}}
- Responsive behaviour: {{what changes per breakpoint}}
- Accessibility notes: {{landmarks, heading order, focus management}}

## 6. Interaction & feedback patterns
{{Forms & validation, notifications/toasts, confirmations for destructive actions, undo, optimistic updates, loading skeletons vs spinners.}}

## 7. Content guidelines
{{Voice & tone, terminology glossary, capitalization, number/date formats.}}

## 8. Usability validation
| Method | Participants | Tasks | Result | Changes made |
|---|---|---|---|---|
| {{e.g. 5-user hallway test on prototype}} | {{n}} | {{tasks}} | {{findings}} | {{changes}} |
