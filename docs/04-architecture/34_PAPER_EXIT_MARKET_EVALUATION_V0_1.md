# Paper Exit Market Evaluation v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Provider-injected single-read exit evaluation; no real vendor, persistence, automatic close or broker execution enabled.

## Purpose

This slice composes the existing market-data freshness boundary with the pure paper-exit fill policy.

It adds one application-level function for:

`open paper position -> one quote read -> freshness result -> paper exit fill decision`

without introducing polling, persistence, broker execution or automatic position closing.

## Function

`evaluatePaperExitFromMarketProvider(provider, position, exitReason, evaluatedAt, policy)`

The evaluator:

1. validates the paper position;
2. requires the position to be open;
3. validates the exit reason;
4. validates the explicit evaluation timestamp;
5. validates the exit/freshness policy;
6. performs exactly one injected `MarketQuoteProvider.readQuote`;
7. preserves unavailable/stale/future market-data states;
8. only if fresh, passes the permit into `evaluatePaperExitFill`.

## Pre-I/O validation

Invalid local input must fail before provider work.

The evaluator rejects before `readQuote` when:

- the paper position is already closed;
- the exit reason is invalid;
- the evaluation timestamp is malformed;
- the freshness policy is invalid.

This avoids wasting provider quota on impossible exit evaluations.

## Result model

Market-data boundary outcomes:

- `market_data_unavailable`;
- `market_data_stale`;
- `market_data_future`.

Exit-policy outcomes, only after a fresh quote:

- `filled`;
- `waiting`;
- `unsupported`.

These remain distinct intentionally.

Examples:

- stale quote is not the same as stop loss not reached;
- missing provider quote is not the same as missing bid/ask;
- target not configured is not the same as a provider failure.

## Provider-error rule

A thrown provider/transport error propagates unchanged.

It is not converted to `market_data_unavailable`.

`market_data_unavailable` is reserved for a successful provider read that explicitly returns no quote.

## Exactly-one-read rule

Each invocation performs at most one quote read.

There is no:

- polling;
- timer;
- hidden retry;
- provider fallback chain;
- automatic re-evaluation.

A future scheduler may decide when to evaluate again, but that lifecycle must remain explicit and separately designed.

## Exit fill behavior

Fresh quotes are still governed by Paper Exit Fill Decision Policy v0.1:

- long exit uses observed bid;
- short exit uses observed ask;
- stop-loss exit requires fresh last price to cross stop loss;
- target exit requires configured target and fresh last price to cross target;
- missing bid/ask stays waiting;
- no LTP fallback for simulated exit fill;
- no depth/liquidity claim beyond the disclosed full-quantity top-of-book assumption.

## Persistence boundary

A `filled` result still contains only `PaperFillEvidence`.

This function does not:

- close a paper position;
- call `planClosePaperTradingMutation`;
- call the paper application service;
- call `compareAndSet`;
- persist a mark;
- write a database;
- submit a broker order.

The close command planner and retry-safe application service remain the only state-transition path.

## Security and isolation

No:

- concrete market-data HTTP client;
- provider credential;
- Supabase/database access;
- PlaceAI resource;
- broker credential;
- live broker execution;
- polling/timers;
- automatic close persistence.

Issue #16 remains authoritative for durable NIVEDGE paper persistence.

## Verification

Automated behavior coverage includes:

- fresh quote -> paper exit fill;
- exactly one provider read;
- stop-loss not reached -> waiting;
- unavailable quote;
- stale quote;
- future-dated quote;
- invalid exit reason before I/O;
- invalid timestamp before I/O;
- invalid freshness policy before I/O;
- closed position before I/O;
- provider instrument drift rejection;
- provider exception transparency;
- source guards against hidden persistence/execution/polling.

The full NIVEDGE CI chain must also pass existing execution safeguards, project isolation, TypeScript, production build and runtime smoke before merge.
