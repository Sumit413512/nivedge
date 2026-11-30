# Incident Response Plan v0.1

## Severity
SEV-0 Critical: suspected unauthorized trading/authorization bypass, secret compromise with execution access, evidence tampering/data corruption affecting trust, broad sensitive-data breach, or conditions requiring immediate execution shutdown.
SEV-1 High: sustained broker execution/reconciliation failure, auth outage, significant data integrity issue, critical provider outage.
SEV-2 Medium: degraded non-critical workflow, isolated connector/import issue, contained operational error.
SEV-3 Low: cosmetic/minor defect without security/data/execution impact.

## Response roles
Incident commander, engineering lead, security/privacy lead, compliance/legal owner, communications/support owner and provider liaison. One person may hold multiple roles in an early team, but responsibilities remain explicit.

## Lifecycle
1. Detect and classify.
2. Contain: disable affected capability/connector, revoke/rotate credentials where needed, stop deployments/writes if they increase risk. For application-level containment, enable `NIVEDGE_MAINTENANCE_MODE=true` to fail closed unsafe private-route mutations while preserving read-only/public access.
3. Preserve evidence: timestamps, logs, source/deploy SHA, provider status, audit records; do not erase evidence during repair.
4. Investigate root cause and blast radius.
5. Eradicate/repair.
6. Recover with reconciliation and regression tests.
7. Communicate to affected users/providers/regulators when the approved legal model requires it.
8. Postmortem with corrective actions and owners.

## Execution-specific kill controls
Architecture must support disabling: all live execution, a specific broker adapter, a specific expert/opportunity, or a specific account connection without disabling evidence viewing unnecessarily.

The maintenance write gate is broader than an execution kill switch: it blocks unsafe matched private-route methods before Auth/database handling. Use the narrower capability kill controls when only one execution/provider surface is affected; use maintenance mode when application writes themselves should be frozen.

## Secret incident
Revoke/rotate provider credential, invalidate sessions if implicated, inspect logs for misuse, re-establish least privilege and verify no secret was committed/logged/client-exposed.

## Data/privacy incident
Preserve factual incident chronology and data categories/subjects affected. Notification obligations/timelines are determined from the then-current Indian legal/regulatory model and counsel; they are not guessed in the runbook.

## Communication rule
Do not claim 'resolved' until containment, repair, reconciliation and verification evidence exist. External messages distinguish confirmed facts from investigation status.