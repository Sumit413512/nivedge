# Paper Entry Market Evaluation v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Provider-injected single-read orchestration; no real vendor or persistence enabled.

## Purpose

This slice composes the two existing safe boundaries:

1. provider-neutral fresh quote reading;
2. deterministic paper-entry fill decisions.

It gives NIVEDGE one application-level function for:

`eligible paper request -> one quote read -> freshness result -> paper fill decision`

without introducing polling, durable execution or a concrete market-data vendor.

## Function

`evaluatePaperEntryFromMarketProvider(provider, request, evaluatedAt, policy)`

The evaluator:

1. validates the paper request;
2. requires `awaiting_market_data`;
3. validates the explicit evaluation timestamp;
4. validates the fill/freshness policy;
5. performs exactly one injected `MarketQuoteProvider.readQuote`;
6. preserves unavailable/stale/future feed states;
7. only if fresh, passes the permit into `evaluatePaperEntryFill`.

## Pre-I/O failure rule

Invalid local input must fail before external provider work.

The evaluator therefore rejects before `readQuote` when:

- paper request state is not `awaiting_market_data`;
- evaluation timestamp is malformed;
- freshness/fill policy is invalid.

This protects provider quota and avoids making external reads for ineligible paper requests.

## Result model

Market-data boundary outcomes:

- `market_data_unavailable`
- `market_data_stale`
- `market_data_future`

Paper-order boundary outcomes, only after a fresh quote:

- `filled`
- `waiting`
- `unsupported`

These states stay separate intentionally. A stale quote is not the same problem as an untouched limit order, and neither should be shown as a generic fill failure.

## Provider-error rule

A thrown provider/transport error is not converted to `market_data_unavailable`.

The original error propagates.

`unavailable` is reserved for a successful provider read that explicitly returns no quote.

This distinction is important for future operational monitoring and user-safe error handling.

## Exactly-one-read rule

Each invocation performs at most one quote read.

There is no:

- polling loop;
- timer;
- hidden retry;
- provider fallback chain;
- automatic resubmission.

A later scheduler may choose when to evaluate again, but that lifecycle must be explicit and separately designed.

## Fill behavior

Fresh quotes are still governed by Paper Fill Decision Policy v0.1:

- DAY market BUY uses ask;
- DAY market SELL uses bid;
- DAY limits fill only when top-of-book satisfies the limit;
- missing ask/bid waits;
- stop orders remain unsupported until trigger lifecycle exists;
- IOC remains unsupported until immediate-cancel lifecycle exists;
- no LTP fallback;
- no depth/liquidity claim beyond the explicitly recorded v0.1 simulation assumption.

## Persistence boundary

A `filled` result contains `PaperFillEvidence` only.

This function does not:

- open a paper position;
- write a repository;
- call `compareAndSet`;
- mutate a database;
- create a durable journal event.

The existing paper-trading command/application service remains the only allowed state-transition path.

## Security and isolation

No:

- concrete market-data HTTP client;
- provider credentials;
- Supabase/database access;
- PlaceAI resource;
- broker credential;
- live broker execution;
- timers/polling;
- automatic paper persistence.

Issue #16 remains the blocker for durable NIVEDGE paper persistence.

## Verification

Automated behavior coverage includes:

- fresh quote -> paper fill;
- exactly one provider read;
- unavailable quote;
- stale quote;
- future-dated quote;
- fresh but unfilled limit order;
- fresh but unsupported stop order;
- invalid request state fails before provider read;
- invalid timestamp fails before provider read;
- invalid policy fails before provider read;
- provider instrument drift rejection;
- provider exception transparency;
- source guards against hidden HTTP/database/broker/timer behavior.

## Next safe step

The next durable-looking product surface should not bypass this boundary.

Two safe directions are available:

1. adapt the existing paper portfolio read-model work to the shared market-data freshness policy; or
2. create an explicit proposed-open command builder that consumes a `filled` result and the user's validated paper plan, without automatically applying the mutation.

A concrete market-data vendor and durable paper persistence remain later, separately approved integrations.
