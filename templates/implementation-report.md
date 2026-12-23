# Implementation Report — {{Product name}} ({{release/milestone}})

| Field | Value |
|---|---|
| Period | {{YYYY-MM-DD → YYYY-MM-DD}} |
| Commit range | {{sha..sha}} |
| CI run | {{URL or log path}} |

## 1. Task status
| Task | Requirement | Status | PR | RED evidence | GREEN evidence |
|---|---|---|---|---|---|
| T-001 | — | done | {{#}} | {{test name failed: reason}} | {{N passed}} |

## 2. Checks actually run
| Check | Command | Result | Output / log |
|---|---|---|---|
| Format | {{cmd}} | pass/fail/not run | {{summary}} |
| Lint | {{cmd}} | {{…}} | {{…}} |
| Typecheck | {{cmd}} | {{…}} | {{…}} |
| Unit + integration | {{cmd}} | {{…}} | {{e.g. 214 passed, 0 failed}} |
| Coverage | {{cmd}} | {{…}} | {{lines %, branches %, diff %}} |
| E2E | {{cmd}} | {{…}} | {{…}} |
| Accessibility (axe) | {{cmd}} | {{…}} | {{violations by severity}} |
| Build | {{cmd}} | {{…}} | {{bundle sizes vs budget}} |
| Secret scan | {{cmd}} | {{…}} | {{…}} |
| Dependency audit | {{cmd}} | {{…}} | {{critical/high count}} |

## 3. Acceptance criteria status
| Requirement | Criteria met? | Evidence |
|---|---|---|
| R-001 | yes/no/partial | {{test name / screenshot}} |

## 4. Design system conformance
- Hardcoded visual values found: {{0 / list}}
- New components/variants added to DS: {{list}}
- Visual regression: {{result}}

## 5. Deviations from spec
| Item | Deviation | Reason | Approved by |
|---|---|---|---|
| {{none}} | — | — | — |

## 6. Known issues & risks
{{Open defects with severity; tech debt created (with issue links).}}
