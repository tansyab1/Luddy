# Deployment Report — {{Product name}} {{vX.Y.Z}}

| Field | Value |
|---|---|
| Version / tag | {{vX.Y.Z}} |
| Commit | {{sha}} |
| Pipeline run | {{URL}} |
| Date | {{YYYY-MM-DD HH:MM UTC}} |
| Operator | {{name}} |

## 1. Pre-deployment checklist
- [ ] QA gate passed (`docs/reports/qa-report.md`), no open blocker/critical.
- [ ] Changelog updated; version tagged.
- [ ] Migrations reviewed; backward compatible or downtime approved.
- [ ] Secrets present in target secret manager; no secrets in repo/config.
- [ ] Backups taken and restore tested within {{period}}.
- [ ] Monitoring dashboards and alerts in place.
- [ ] Rollback procedure rehearsed on staging.

## 2. Staging
| Step | Result | Evidence |
|---|---|---|
| Deploy | {{…}} | {{log}} |
| Migrations | {{…}} | {{…}} |
| Health (`/healthz`, `/readyz`) | {{…}} | {{…}} |
| Smoke tests (core journeys) | {{…}} | {{…}} |
| Security headers verified | {{…}} | {{…}} |
| Error rate / logs clean | {{…}} | {{…}} |

## 3. Production (requires explicit human approval)
| Field | Value |
|---|---|
| Approved by | {{name}} |
| Approval date | {{date}} |
| Strategy | {{blue-green / canary x% / rolling}} |

| Step | Result | Evidence |
|---|---|---|
| Deploy | {{…}} | {{…}} |
| Health & smoke | {{…}} | {{…}} |
| Metrics after {{30}} min (errors, latency, saturation) | {{…}} | {{…}} |

## 4. Rollback plan
- Trigger conditions: {{e.g. error rate > 2% for 5 min, failed smoke test}}
- Procedure: {{exact steps / command}}
- Data rollback: {{migration down / restore point}}
- Expected time to recover: {{…}}

## 5. Post-deployment
- Issues observed: {{none / list}}
- Follow-up tasks: {{links}}
