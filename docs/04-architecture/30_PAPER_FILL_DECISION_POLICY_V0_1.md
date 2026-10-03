# Paper Fill Decision Policy v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure deterministic simulation boundary; no vendor, database or broker runtime enabled.

## Purpose

This slice connects the existing market-data freshness foundation to the paper-trading domain without activating a real market-data provider or persistent paper executor.

It answers one narrow question:

> Given one already-fresh quote for the exact paper-order instrument, can this paper entry be simulated now, should it keep waiting, or is the order behavior not yet modeled safely?

The evaluator does not poll, persist, submit broker orders or create quotes.

## Required input boundary

A fill decision requires:

- a validated `PaperFollowRequest` in `awaiting_market_data`;
- a `FreshMarketQuotePermit`;
- the exact required market-data freshness policy;
- a versioned paper-fill methodology.

The freshness permit is revalidated against the required policy before it can influence a fill.

The paper request and quote must bind the exact same canonical instrument.

The quote observation and simulated fill evaluation must both fall inside the paper-follow request window.

## v0.1 supported order semantics

### DAY market orders

For a fresh quote:

- BUY uses the observed ask;
- SELL uses the observed bid.

If the required ask/bid is missing, the result is `waiting`.

The simulator does not fall back to LTP when executable top-of-book data is unavailable.

### DAY limit orders

BUY limit:
- fill only when observed ask <= limit price;
- fill at the observed ask.

SELL limit:
- fill only when observed bid >= limit price;
- fill at the observed bid.

If the limit is not reached, the result is `waiting: limit_not_reached`.

## Explicitly unsupported in v0.1

### Stop orders

`stop_market` and `stop_limit` return:

`unsupported: stop_order_requires_trigger_state`

A correct stop simulation needs durable trigger state across market observations. A single quote is not enough to model that lifecycle safely.

### IOC

`validity: ioc` returns:

`unsupported: ioc_requires_order_lifecycle`

IOC requires immediate-fill/immediate-cancel lifecycle semantics. Those are not modeled yet.

Failing closed is safer than pretending these order types behave like ordinary DAY orders.

## Fill timestamp rule

The simulated fill timestamp is the later of:

- quote `receivedAt`;
- freshness permit `evaluatedAt`.

This prevents the simulation from claiming a fill before NIVEDGE received the market observation used for the decision.

## Liquidity limitation

The current provider-neutral quote contract contains top-of-book prices but does not contain bid/ask quantity or market depth.

Therefore v0.1 records this explicit simulation assumption in every fill:

> Full paper quantity is assumed fillable at the observed top-of-book price because quote depth/size is not modeled in v0.1.

This is a simulation assumption, not a statement about real executable liquidity.

A future depth-aware methodology must be versioned separately rather than silently changing historical paper-fill semantics.

## Fill evidence

A successful decision produces normal `PaperFillEvidence` with:

- `executionMode: "paper"`;
- paper-follow request identity;
- versioned methodology;
- market-data source reference;
- market-data observation timestamp;
- simulated fill timestamp;
- simulated fill price;
- exact paper quantity;
- assumptions describing:
  - no broker order was submitted;
  - ask/bid pricing rule;
  - full-quantity top-of-book assumption;
  - freshness policy;
  - market/limit methodology.

It remains simulation evidence and must never be represented as broker execution evidence.

## Safety boundaries

This slice performs no:

- real market-data HTTP;
- polling or timer scheduling;
- Supabase/database access;
- durable position mutation;
- broker credential handling;
- broker order submission;
- live trading;
- automatic resubmission;
- PlaceAI access.

The output may later be supplied to the existing paper-trading command/service layer, but persistence remains blocked until issue #16 is resolved with a dedicated NIVEDGE-only database environment.

## Verification coverage

Automated tests cover:

- market BUY at ask;
- market SELL at bid;
- BUY limit fill/wait;
- SELL limit fill/wait;
- missing ask/bid wait states;
- stop-order unsupported state;
- IOC unsupported state;
- exact instrument binding;
- request lifecycle state;
- request-window chronology;
- fill timestamp not preceding quote receipt;
- freshness-permit tampering;
- stale forged permit rejection;
- absence of hidden network/database/broker/timer behavior.

## Next safe extension

The next implementation should compose:

`MarketQuoteProvider -> readFreshMarketQuote -> evaluatePaperEntryFill`

behind a provider-injected application boundary.

That orchestration must still:
- make at most one explicit quote read per evaluation;
- surface unavailable/stale/future/waiting/unsupported separately;
- never auto-poll;
- never invent a fill;
- never persist until a dedicated NIVEDGE persistence environment is approved.
