# Paper Exit Fill Decision Policy v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure fresh-quote exit decision; no provider read, persistence, automatic close or broker execution enabled.

## Purpose

This slice adds the paper-exit equivalent of the existing entry fill policy.

It answers one narrow question:

**Given an already-open paper position and a validated fresh quote, can NIVEDGE construct paper exit fill evidence for the requested exit reason?**

It does not close the position.

The existing close command planner and retry-safe application service remain the only state-transition path.

## Function

`evaluatePaperExitFill(position, freshPermit, exitReason, policy)`

Inputs:

- validated open paper position;
- validated fresh market quote permit;
- requested exit reason;
- exit fill policy.

Supported exit reasons:

- `manual`;
- `strategy_exit`;
- `stop_loss`;
- `target`.

Invalid exit-reason strings fail closed at runtime.

## Exit-side pricing

Paper exits use the side of the book that would be relevant to closing the position:

- long position -> exit is a sell -> use observed **bid**;
- short position -> exit is a buy -> use observed **ask**.

There is no LTP fallback for the simulated fill price.

If the required bid/ask is unavailable, the decision remains `waiting`.

## Trigger rules

### Manual / strategy exit

No stop/target trigger is inferred.

A fresh quote with the required closing side price may produce paper exit evidence.

### Stop loss

The fresh quote `lastPrice` must have reached or crossed the configured stop:

- long: `lastPrice <= stopLoss`;
- short: `lastPrice >= stopLoss`.

If not reached, the result is:

`waiting / stop_loss_not_reached`

### Target

A target must exist.

If no target is configured:

`unsupported / target_not_configured`

If configured, the fresh quote `lastPrice` must have reached or crossed it:

- long: `lastPrice >= target`;
- short: `lastPrice <= target`.

If not reached:

`waiting / target_not_reached`

## Chronology and identity

The exit decision fails closed when:

- the position is not open;
- the quote instrument does not exactly match the position instrument;
- the quote observation predates `position.openedAt`;
- the simulated exit timestamp would predate `position.openedAt`;
- the freshness permit does not match the required freshness policy.

## Evidence

A successful decision returns `PaperFillEvidence` containing:

- paper request binding;
- market-data source reference;
- quote observation timestamp;
- simulated fill timestamp;
- simulated exit price;
- paper quantity;
- methodology version;
- explicit assumptions;
- freshness-policy reference;
- exit-reason disclosure.

The evidence states that no broker order was submitted.

## Important distinction

A fresh portfolio mark and a paper exit fill are different.

Portfolio valuation may use `lastPrice`.

A simulated exit uses the executable side of top of book:

- bid for long exits;
- ask for short exits.

This avoids showing an exit at a price that was not actually represented on the closing side.

## Side-effect boundary

This module performs no:

- provider read;
- polling;
- retry;
- repository lookup;
- compare-and-set;
- database/Supabase call;
- broker call;
- automatic close;
- live trading.

A filled result is evidence only.

## Safety and isolation

No PlaceAI resource is referenced.

Issue #16 remains authoritative: durable NIVEDGE persistence cannot be enabled until a dedicated NIVEDGE-only environment is verified.

## Verification

Automated coverage includes:

- long manual exit uses bid;
- short manual exit uses ask;
- long/short stop-loss trigger behavior;
- long/short target trigger behavior;
- missing bid/ask wait states;
- target-not-configured state;
- invalid exit reason rejection;
- stale/forged freshness permit rejection;
- instrument mismatch rejection;
- exit chronology checks;
- closed-position rejection;
- source guards against persistence/provider/broker/timer behavior.

The full NIVEDGE CI chain must also pass existing execution safeguards, project isolation, TypeScript, production build and runtime smoke before merge.
