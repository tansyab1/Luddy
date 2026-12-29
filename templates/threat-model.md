# Threat Model — {{Product name}}

Method: STRIDE per trust boundary. Baseline: `standards/security.md` (ASVS L{{1/2}}).

## 1. Assets
| Asset | Why it matters | Classification |
|---|---|---|
| {{user accounts}} | {{account takeover}} | {{personal}} |

## 2. Data flow & trust boundaries
```mermaid
flowchart LR
  subgraph Internet
    U([User browser])
  end
  subgraph App boundary
    W[Web/API] --> D[(Database)]
  end
  U -- HTTPS --> W
  W -- HTTPS --> X[({{Third party}})]
```

## 3. Threats
| ID | Boundary / component | STRIDE | Threat | Likelihood | Impact | Mitigation | Requirement / test |
|---|---|---|---|---|---|---|---|
| T1 | Browser → API | Spoofing | {{credential stuffing}} | {{M}} | {{H}} | {{rate limit, MFA, breach check}} | {{SR-1 / test}} |
| T2 | API → DB | Tampering | {{SQL injection}} | {{L}} | {{H}} | {{parameterised queries}} | {{SR-2}} |
| T3 | API | Elevation | {{IDOR on /resources/:id}} | {{M}} | {{H}} | {{resource-level authz checks}} | {{SR-3}} |

## 4. Security requirements derived
| ID | Requirement | Verified by |
|---|---|---|
| SR-1 | {{…}} | {{test / scan / review}} |

## 5. Residual risks accepted
| Risk | Reason accepted | Accepted by | Date |
|---|---|---|---|
| {{item or "None"}} | {{…}} | {{…}} | {{…}} |
