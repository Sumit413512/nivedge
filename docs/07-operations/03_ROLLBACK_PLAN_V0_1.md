# Rollback Plan v0.2

## Application rollback

### Verified development path — Cloudflare Workers
NIVEDGE's current verified deployment path is the stable Cloudflare development Worker. A normal `wrangler deploy` creates a new Worker version and a deployment that routes 100% of traffic to it. The development workflow must preserve rollback evidence without automatically rolling traffic back.

For each stable development deployment:
1. stop overlapping promotion through the existing workflow concurrency control;
2. capture the currently active Cloudflare Worker deployment before changing code in service;
3. require that baseline to be one version serving 100% of traffic;
4. deploy the reviewed source SHA;
5. verify the stable workers.dev route, `/healthz`, public routes and privacy/security probes;
6. re-read Cloudflare deployment history and require a different active deployment/version while the immediately previous deployment/version remains listed;
7. record only non-sensitive fingerprints of previous/current deployment evidence in the public workflow summary;
8. retain the exact rollback ID only in ephemeral runner/API state and re-query Cloudflare at incident time before any rollback.

An authorized rollback, if actually required, uses the current Cloudflare Worker rollback mechanism with an explicitly selected retained version, for example `wrangler rollback <VERSION_ID> --name nivedge --message "<incident reference>"`. The normal deployment workflow must never perform rollback automatically.

Before rollback:
- enable maintenance mode if application mutations should be frozen;
- identify the last verified-good source/deployment evidence;
- confirm the intended Worker version is still retained and deployable;
- compare bindings/data assumptions between current and target versions;
- reconcile any uncertain broker/external side effect independently;
- remember that Worker rollback changes Worker code/deployment traffic, not connected database/storage state.

After rollback:
- wait for deployment propagation;
- verify `/healthz`, public/private route boundaries and applicable Auth/browser flows;
- verify the incident symptom is resolved without weakening controls;
- record incident, target/source evidence and restoration checks.

The development workflow proves rollback-target availability only; it does **not** execute rollback as part of routine deployment.

### Production path
No NIVEDGE production deployment target has been accepted yet. Production rollback procedure must be defined against the explicitly approved production hosting/data architecture before Gate 8+ acceptance. Development Cloudflare evidence must not be relabelled as production rollback acceptance.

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
Submitted orders are external financial events and cannot be "rolled back" like code. Never compensate automatically by sending the opposite trade. Reconcile authoritative broker status and require an explicit user/approved operational action for any corrective order.

## Feature rollback
High-risk capabilities use server-controlled configuration/capability gates where feasible so live execution, a broker adapter, expert publishing, evidence display, edge request budgeting or private mutations can be disabled independently.

## Legal/content rollback
Published terms/disclosures are versioned. A new legal version can be superseded, not historically overwritten; existing consent remains linked to the version accepted.
