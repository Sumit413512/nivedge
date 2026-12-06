# Rollback Plan v0.2

Last updated: 2026-12-01

## Application rollback

The current verified development path is Cloudflare Workers for PR preview and stable development. Vercel is the protected pre-launch host for `nivedge.net` and production-hosting candidate, but production acceptance has not yet been granted.

For a bad development application deployment:
1. stop additional promotion;
2. enable maintenance write containment if unsafe mutations must be frozen during investigation;
3. identify the last verified good source SHA and deployment evidence;
4. rebuild/redeploy that reviewed source revision through the controlled Cloudflare development workflow rather than editing the live Worker ad hoc;
5. verify `/healthz`, public/read-only routes and the relevant private boundary;
6. verify security/privacy headers and stable route behavior;
7. record incident/redeployment evidence.

Before production launch, exercise the Vercel candidate rollback/promotion mechanism against the exact production candidate revision. Keep automatic custom-domain assignment disabled; rollback or promotion must be explicit and must not remove pre-launch access protection until production acceptance.

## Database rollback philosophy
Prefer additive migrations and forward-fix over blind down migrations. Data-loss risk takes priority over cosmetic rollback speed.

Before any destructive migration:
- backup/restore point confirmed;
- affected tables/rows and lock/runtime impact estimated;
- application compatibility window defined;
- repair/reversal SQL reviewed;
- non-production rehearsal completed.

If a migration fails after partial application, freeze dependent application writes, inspect actual schema/data state and apply a reviewed repair migration. Never assume transactional rollback if DDL/external side effects prove otherwise.

## Broker/execution rollback
Submitted orders are external financial events and cannot be "rolled back" like code. Never compensate automatically by sending the opposite trade. Reconcile authoritative broker status and require an explicit user/approved operational action for any corrective order.

## Feature rollback
High-risk capabilities use server-controlled configuration/capability gates where feasible so live execution, a broker adapter, expert publishing or a new evidence display can be disabled independently.

The broad maintenance gate is an incident containment tool, not a substitute for execution-specific kill controls or deployment/database rollback.

## Legal/content rollback
Published terms/disclosures are versioned. A new legal version can be superseded, not historically overwritten; existing consent remains linked to the version accepted.
