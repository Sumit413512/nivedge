# Nivedge System Architecture — v0.1

Status: architecture candidate pending Gate 2/3 review.

## High-level topology
Browser → Vercel Next.js App Router → server actions/route handlers/domain services → Supabase Postgres/Auth/Storage + broker adapters + market-data provider + future transactional email/observability.

## Architectural domains
1. Identity & Authorization.
2. Regulatory Identity / Compliance.
3. Research & Opportunities.
4. Broker Connections.
5. Execution Evidence / Reconciliation.
6. Performance / Evidence Analytics.
7. Stress Testing / Paper Engine.
8. User-confirmed Execution.
9. Marketplace Entitlements/Commercial.
10. Audit / Security / Incidents.

## Boundary rules
- React Server Components default for read-heavy non-interactive pages.
- Broker tokens and privileged service credentials are server-only.
- Public and user-scoped data use different cache policies.
- Raw broker payloads are restricted; normalized minimum fields are exposed according to RLS.
- Order placement is isolated in a dedicated execution service with idempotency and explicit user-confirmation evidence.
- Analytics calculations are versioned and reproducible.
- Regulatory display eligibility is a separate state from calculation completion.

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

## Reliability model
Broker webhooks accelerate state; periodic reconciliation against broker order/trade books is authoritative recovery. Ambiguous order-placement timeouts are reconciled before any retry to prevent duplicate live orders.

## Observability
Structured logs use event IDs/correlation IDs and never broker access tokens, passwords, authorization codes, full PAN/account numbers or sensitive raw payloads.
