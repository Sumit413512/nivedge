# ADR-001 — User-confirmed live execution in MVP

Status: ACCEPTED FOR IMPLEMENTATION; production legal validation remains required
Date: 2026-09-04

## Context
Nivedge lets traders selectively execute evidence-backed opportunities through their own broker accounts. Current Indian Research Analyst terms prohibit an RA from executing/carrying out trades on behalf of a client, and the current retail-algo framework introduces additional controls for automated execution.

## Decision
MVP live execution is non-discretionary and user-directed:
1. user opens a specific eligible opportunity/version;
2. server creates an immutable execution intent;
3. server validates broker capability, instrument mapping, freshness and risk constraints;
4. user sees the complete broker order ticket;
5. user explicitly confirms that exact order;
6. server submits the confirmed order once to the user's own connected broker;
7. broker events are reconciled into actual fills/outcomes.

No expert, strategy, scheduler or background worker may create a live order for a trader without a fresh eligible user confirmation in MVP.

## Consequences
- Execution confirmation is a first-class auditable entity.
- Confirmation is single-use and bound to user, intent, opportunity version and order draft/version.
- Any change to quantity/order type/price/trigger after confirmation requires a new confirmation.
- Ambiguous broker timeouts enter reconciliation rather than blind retry.
- Auto-follow/copy trading is explicitly outside MVP and needs a future ADR plus legal/broker/exchange review.
