# Paper Fill Friction Integration v0.1

Date: 2026-10-04
Gate: 4 — Development Foundation
Roadmap stage: 4 — Paper trading engine
Status: Optional friction-aware paper fills; no durable persistence or net-after-charges P&L enabled.

## Purpose

This slice integrates the versioned paper execution-friction policy into entry and exit fill generation without changing legacy callers.

When no friction policy is supplied, existing paper fill behavior remains unchanged.

When a friction policy is supplied:

- the observed eligible top-of-book price remains the market reference;
- adverse slippage changes the simulated fill price;
- limit fills are capped so the simulated fill never violates the user's limit;
- simulated charge evidence is recorded structurally with the fill;
- the fill remains paper-only evidence and does not persist or execute by itself.

## Structured friction evidence

PaperFillEvidence.executionFriction may contain:

- policy reference;
- phase (entry or exit);
- simulated order side;
- observed reference price;
- configured slippage bps;
- effective slippage bps;
- optional limit price;
- simulated fill price;
- turnover;
- slippage cost;
- fixed simulated charge;
- turnover-charge rate;
- turnover simulated charge;
- total simulated charges;
- total execution friction;
- human-readable assumptions.

The paper-fill persistence boundary recomputes and validates the arithmetic.

It rejects inconsistent stored evidence such as:

- friction simulated price not matching the fill price;
- effective slippage inconsistent with observed/fill prices;
- effective slippage above configured slippage;
- limit-price violation;
- turnover inconsistent with fill price × quantity;
- turnover charge inconsistent with turnover × configured rate;
- total charges inconsistent with components;
- total friction inconsistent with slippage cost + charges.

## Entry fill integration

Entry fill remains governed first by the existing fresh-quote and order-lifecycle policy.

The friction layer runs only after:

- paper request is in awaiting_market_data;
- quote identity/freshness is valid;
- requested order type is supported;
- required ask/bid is available;
- a limit order's observed side price reaches the user limit.

For a limit order, adverse slippage is capped:

- buy fill cannot exceed the buy limit;
- sell fill cannot go below the sell limit.

The structured record stores the effective slippage actually applied after the cap.

## Exit fill integration

Exit trigger logic remains unchanged.

Stop-loss and target decisions still use the fresh observed last price.

Only after the exit is eligible does friction apply to the executable side price:

- long exit uses observed bid, then adverse sell slippage;
- short exit uses observed ask, then adverse buy slippage.

This avoids changing the trigger condition merely because a simulated slippage policy exists.

## P&L semantics

Paper-position P&L already derives from stored entry and exit fill prices.

Therefore, after this integration:

- gross paper P&L automatically reflects simulated slippage;
- slippage must not be subtracted again;
- structured simulated charges are not yet deducted from realizedPnl.

A later dedicated net-P&L slice will add explicit gross/charges/net semantics without silently redefining the existing field.

## Backward compatibility

executionFrictionPolicy is optional in entry and exit decision policies.

If omitted:

- fill prices remain the observed eligible bid/ask;
- PaperFillEvidence.executionFriction is absent;
- existing tests/callers preserve their prior behavior.

## Claims boundary

Configured charges are simulation assumptions only.

This slice does not claim exact Zerodha, Upstox, Dhan, STT, GST, exchange, stamp-duty, SEBI or other live statutory/broker fee schedules.

## Side-effect boundary

This slice introduces no provider read beyond the existing quote evaluation flow, repository mutation, database/Supabase write, broker call, live trading, timer/polling, automatic paper open/close, or PlaceAI resource.

## Verification

Automated coverage includes friction-aware market entry, friction-aware exit, legacy compatibility, buy-limit slippage caps, effective slippage recording, structured simulated charge evidence, stored-evidence arithmetic revalidation, tamper rejection, and gross realized P&L reflecting slippage-adjusted fill prices.

The full NIVEDGE CI chain must also pass existing execution safeguards, market-data tests, paper lifecycle tests, project isolation, TypeScript, production build and runtime smoke before merge.
