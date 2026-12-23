# QA Report — {{Product name}} {{version / RC}}

| Field | Value |
|---|---|
| Build / commit | {{sha}} |
| Environment | {{staging URL / local}} |
| Tester(s) | {{names / agent}} |
| Date | {{YYYY-MM-DD}} |
| Recommendation | Go / No-go |

## 1. Scope
{{Requirements and journeys covered; what was not tested and why.}}

## 2. Functional verification
| Journey / Req | Result | Evidence |
|---|---|---|
| J1 / R-001 | pass/fail | {{steps, screenshot, test run}} |

## 3. Product review vs PRD & UX spec
{{Gaps between PRD/UX intent and the build; copy issues; empty/error states.}}

## 4. Design system & visual review
| Check | Result | Notes |
|---|---|---|
| Tokens only (no hardcoded values) | {{…}} | |
| All component states present | {{…}} | |
| Responsive 320/768/1024/1440 | {{…}} | |
| Light/dark (if scoped) | {{…}} | |
| Visual regression diffs reviewed | {{…}} | |

## 5. Accessibility
| Check | Result | Notes |
|---|---|---|
| axe (0 serious/critical) | {{…}} | |
| Lighthouse a11y ≥ 95 | {{score}} | |
| Keyboard-only core journeys | {{…}} | |
| Screen reader smoke ({{tool}}) | {{…}} | |
| Zoom 200%/400% reflow | {{…}} | |
| Reduced motion | {{…}} | |

## 6. Performance
| Metric | Budget | Measured | Pass |
|---|---|---|---|
| LCP (p75 mobile) | < 2.5 s | {{…}} | {{…}} |
| INP | < 200 ms | {{…}} | {{…}} |
| CLS | < 0.1 | {{…}} | {{…}} |
| JS bundle (gz) | {{budget}} | {{…}} | {{…}} |

## 7. Security review
{{Findings from code/security review, header check, dependency audit, authz tests.}}

## 8. Defects
| ID | Title | Severity (blocker/critical/major/minor) | Repro steps | Status | Fix ref |
|---|---|---|---|---|---|
| D-001 | {{…}} | {{…}} | {{…}} | open/fixed/accepted | {{PR}} |

Open blocker/critical: **{{0}}**

## 9. Sign-off
| Role | Name | Decision | Date |
|---|---|---|---|
| Product owner | {{name}} | {{Accept RC / Reject}} | {{date}} |
