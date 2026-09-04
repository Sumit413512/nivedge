# Rollback Plan v0.1

## Application rollback
Vercel production releases are tied to Git commits. For a bad application deployment:
1. stop additional promotion;
2. identify last verified good deployment/source SHA;
3. use Vercel rollback/promote capability available to the project;
4. verify `/`, critical auth/app routes and `/healthz`;
5. inspect logs/console/network once live tooling is authorized;
6. record incident/release evidence.

## Database rollback philosophy
Prefer additive migrations and forward-fix over blind down migrations. Data-loss risk takes priority over cosmetic rollback speed.

Before any destructive migration:
- backup/restore point confirmed;
- affected tables/rows and lock/runtime impact estimated;
- application compatibility window defined;
- repair/reversal SQL reviewed;
- non-production rehearsal completed.

If a migration fails after partial application, freeze dependent application writes, inspect actual schema/data state, and apply a reviewed repair migration. Never assume transactional rollback if DDL/external side effects prove otherwise.

## Broker/execution rollback
Submitted orders are external financial events and cannot be 'rolled back' like code. Never compensate automatically by sending the opposite trade. Reconcile authoritative broker status and require an explicit user/approved operational action for any corrective order.

## Feature rollback
High-risk capabilities use server-controlled configuration/capability gates where feasible so live execution, a broker adapter, expert publishing or a new evidence display can be disabled independently.

## Legal/content rollback
Published terms/disclosures are versioned. A new legal version can be superseded, not historically overwritten; existing consent remains linked to the version accepted.