# Market Data Freshness Foundation v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap dependency: market-data/provider foundation for Stage 4 paper trading  
Status: Implementation candidate; no external market-data provider is connected.

## Purpose

Paper trading must never create marks or future simulated fills from arbitrary UI numbers or stale provider data.

This slice defines the provider-neutral quote contract and freshness rules that every future market-data adapter must satisfy before its data can be trusted by paper-trading or options workflows.

## Normalized quote

A market quote contains:

- canonical instrument identity;
- source reference;
- observed timestamp;
- received timestamp;
- last traded/reference price;
- optional bid;
- optional ask.

Validation requires:

- supported canonical market;
- non-empty symbol/instrument identity;
- non-empty source reference;
- timezone-aware ISO 8601 timestamps;
- received timestamp not earlier than observed timestamp;
- finite positive last price;
- finite positive bid/ask when present;
- bid not greater than ask.

NIVEDGE does not invent missing bid/ask values.

## Freshness policy

A policy contains:

- versioned policy reference;
- maximum quote age in milliseconds;
- allowed future clock-skew tolerance in milliseconds.

The evaluation timestamp is supplied explicitly by the caller. The domain does not call `Date.now()`.

### Exact cutoff

A quote whose age is exactly equal to `maxAgeMs` remains fresh.

A quote older by even one millisecond becomes stale.

### Future timestamps

A small configurable future skew may be tolerated for clock differences.

If the observed or received timestamp is beyond the allowed future-skew boundary, the quote is classified as `future` and fails closed for fresh-data use.

## Freshness states

The domain distinguishes:

- `fresh`;
- `stale`;
- `future`.

`requireFreshMarketQuote` converts stale/future states into a typed `MarketDataFreshnessError`:

- `market_data_stale`;
- `market_data_from_future`.

This allows a paper engine to stop safely instead of silently using old or impossible data.

## Fresh quote permit

A successful freshness check returns a permit that binds:

- the validated quote;
- evaluation timestamp;
- calculated quote age;
- policy reference;
- maximum age;
- allowed future skew.

A future simulated-fill or mark pipeline can retain this permit as the trust boundary between provider data and paper-trading evidence.

## Provider-neutral read boundary

`MarketQuoteProvider` exposes one operation:

`readQuote(instrument)`

`readFreshMarketQuote`:

1. normalizes the requested instrument and snapshots the validated freshness policy;
2. performs exactly one provider read with a separate instrument copy;
3. returns `unavailable` when the provider has no quote;
4. rejects a provider response for a different instrument;
5. validates the quote;
6. evaluates freshness;
7. returns fresh/stale/future explicitly.

It does not:

- retry;
- poll;
- call another provider;
- fabricate replacement data;
- connect Supabase;
- place broker orders;
- create paper fills.

## Why exact instrument binding matters

A provider adapter must not satisfy a request for one contract with a quote for another contract.

For options this is especially important because two instruments can differ only by:

- strike;
- expiry;
- Call/Put side;
- provider instrument token.

Any identity drift is treated as a provider contract error.

The provider's instrument argument must not be the private reference later used for identity comparison. A provider-local argument change cannot authorize a different response instrument. The caller's original instrument is untouched.

Freshness evaluation uses the policy captured before the await. Changing the caller's policy reference, age limit or future-skew limit while the provider is running cannot upgrade a stale/future quote to fresh. Invalid policy input fails before provider access. Exact cutoffs, missing-quote behavior and single-read/no-retry semantics remain unchanged for valid requests.

## Current non-goals

This slice does not yet implement:

- NSE/BSE/NFO vendor HTTP clients;
- WebSocket subscriptions;
- options-chain ingestion;
- candle history;
- automatic provider failover;
- redistribution/storage policy;
- simulated-fill pricing methodology;
- durable market-data storage.

Those require separate reviewed slices.

## Verification

`test:market-data` covers:

- valid normalized quote;
- exact max-age cutoff;
- stale-by-one-millisecond behavior;
- future-skew tolerance;
- future-dated rejection;
- typed stale-data error;
- zero/negative price rejection;
- inverted bid/ask rejection;
- impossible receive chronology;
- invalid freshness policy;
- fresh provider read;
- provider unavailable;
- stale provider result;
- provider instrument mismatch;
- exactly one provider read;
- no hidden network/database/broker behavior.

The full CI chain must also pass TypeScript, existing paper/broker safety tests, production build and runtime smoke before merge.
