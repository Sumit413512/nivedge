# Nivedge System Architecture — v0.2

Last updated: 2026-12-01
Status: Gate 4 development architecture; production provider/environment boundaries remain conditional.

## High-level topology

Current development topology:

Browser → Cloudflare Worker/OpenNext + Next.js App Router → server route/actions/domain services → dedicated NIVEDGE Development Supabase Postgres/Auth + controlled paper/research/broker-domain adapters.

Future approved integrations may add licensed market-data providers, broker APIs, transactional email and observability systems behind reviewed server-side boundaries.

Vercel is now the protected pre-launch host for the acquired `nivedge.net` domain and the current production-hosting candidate. It is **not** production-accepted. Production Auth/persistence and provider topology remain undesignated/unapproved, and development architecture must not be described as production merely because a custom domain or provider build exists.

## Architectural domains
1. Identity & Authorization.
2. Regulatory Identity / Compliance.
3. Research & Opportunities.
4. Broker Connections.
5. Execution Evidence / Reconciliation.
6. Performance / Evidence Analytics.
7. Stress Testing / Paper Engine.
8. User-confirmed Execution.
9. Marketplace Entitlements / Commercial.
10. Audit / Security / Incidents.

## Boundary rules
- React Server Components remain the default for read-heavy non-interactive pages where appropriate.
- Broker tokens, service credentials and privileged database material are server-only.
- PlaceAI and NIVEDGE persistence/deployment identities remain isolated; the known PlaceAI Supabase project is explicitly forbidden.
- Public and user-scoped data use different cache/privacy policies.
- Raw broker/provider payloads are restricted; normalized minimum fields are exposed only through authorized boundaries.
- Order placement is isolated from research/paper paths and requires explicit confirmation plus the reviewed execution safety permits before any future provider submission.
- Unknown provider submission state is reconciled before retry; no blind resubmission.
- Analytics/evidence calculations are versioned and reproducible.
- Regulatory display eligibility is separate from calculation completion.
- Exact option-contract identity is persisted and filtered only where that durable identity exists; symbol/URL inference is not account truth.
- Maintenance mode can freeze protected unsafe application writes before normal Auth/database handling while preserving safe reads/liveness.
- Coarse Cloudflare request budgeting is defense-in-depth and remains inactive until explicitly approved.

## Event concepts
- broker.connection.authorized
- broker.sync.started/completed/failed
- broker.order.received
- broker.trade.received
- execution.reconciled
- opportunity.created/versioned/published/withdrawn
- evidence.metric.computed
- evidence.verification.updated
- paper.follow.started/stopped
- execution.intent.created
- execution.confirmed
- execution.order.submitted/acknowledged/rejected/filled
- compliance.registration.expiring/expired
- consent.accepted
- security.high_risk_action
- operations.maintenance.enabled/disabled

## Reliability model

Broker webhooks/callbacks may accelerate reconciliation but are not authoritative order truth. Periodic/manual reconciliation against approved provider order/trade evidence is the recovery path. Ambiguous order-placement outcomes are reconciled before any retry to prevent duplicate live orders.

Current development runtime includes fail-closed mutation maintenance controls, stable health/privacy probes, project-isolation guards and bounded performance-regression smoke. These are operational foundations, not production SLO/SLA evidence.

## Observability

Structured logs use event/correlation IDs and must never include broker access tokens, passwords, authorization codes, full PAN/account numbers or sensitive raw payloads.

Cloudflare development observability may be used for the current development Worker. Production logging/retention/alerting ownership must be explicitly approved with the production environment.
