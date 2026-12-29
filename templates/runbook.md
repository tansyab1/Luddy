# Runbook — {{Product name}}

## 1. Service overview
| Item | Value |
|---|---|
| Owner / on-call | {{team / rotation}} |
| Environments | {{staging URL}}, {{production URL}} |
| Repo | {{URL}} |
| Dashboards | {{URLs}} |
| Status page | {{URL or N/A}} |

## 2. Architecture quick reference
{{Link to docs/architecture/architecture.md; list of containers and dependencies with their health checks.}}

## 3. Deploy & rollback
- Deploy: {{command / pipeline}}
- Rollback: {{command / pipeline, expected duration}}
- Feature flags: {{tool, how to kill-switch a feature}}

## 4. Alerts & responses
| Alert | Meaning | First response | Escalation |
|---|---|---|---|
| {{High 5xx rate}} | {{…}} | {{check recent deploy → rollback}} | {{…}} |
| {{DB connections saturated}} | {{…}} | {{…}} | {{…}} |

## 5. Common operations
- Rotate a secret: {{steps}}
- Restore from backup: {{steps, RPO/RTO}}
- Run a migration manually: {{steps}}
- Scale up/down: {{steps}}

## 6. Incident process
1. Acknowledge, assign incident lead.
2. Mitigate first (rollback / flag off), then diagnose.
3. Communicate status every {{30}} min.
4. Post-incident review within {{5}} business days; actions become tasks.
