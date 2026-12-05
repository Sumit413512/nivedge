# NIVEDGE Paper Portfolio Quote Concurrency v0.1

Date: 2026-12-06  
Scope: Stage 14 read-model latency hardening; no new market-data provider or persistence behavior

## Problem

The Paper Trades portfolio read model can contain multiple open simulated positions.

Before this slice, every open position performed one freshness-validated market quote read serially. The semantics were correct, but read latency grew linearly with the number of open positions even when the market-data provider could safely serve independent reads concurrently.

Unbounded `Promise.all` is also unacceptable because it can create a burst against a provider and make rate-limit behavior unpredictable.

## Contract

The portfolio read model now uses a fixed maximum of:

`maxConcurrentPaperPortfolioQuoteReads = 4`

for independent read-only quote requests.

The concurrency limit is internal to the read model and does not imply a provider entitlement, SLA or production quota.

## Two-phase processing

### Phase 1 — validate the complete storage snapshot

Before any market-data request begins, the model validates/classifies every supplied aggregate:

- owner/user binding;
- revision;
- request lifecycle state;
- duplicate request IDs;
- required position for active/completed requests;
- duplicate position IDs;
- request/position/terminal chronology;
- closed-position accounting.

Invalid stored state therefore fails before concurrent provider I/O begins.

### Phase 2 — bounded open-position quote reads

Only validated open positions enter the quote-read queue.

The worker pool:

- starts at most four read tasks at once;
- performs exactly one existing `readFreshMarketQuote` call per open position;
- performs no read for draft, awaiting-market-data, cancelled, expired or closed positions;
- never retries a failed provider call;
- retains the existing freshness policy and canonical instrument binding;
- preserves provider exceptions instead of converting them to fake/unavailable data.

A provider failure can occur while other reads from the same bounded four-read wave are already in flight. There is still no hidden retry or fallback provider.

## Deterministic projection

Concurrent I/O does not mutate portfolio totals directly.

Each quote task returns a projection/contribution record. Results are reduced in the original validated candidate order and the final rows retain the existing newest-first deterministic sort.

The following semantics are unchanged:

- fresh/stale/future/unavailable counts;
- gross/net unrealized P&L;
- simulated charges;
- total P&L nullability when any open mark is non-fresh;
- stop/target exit-trigger projection;
- option-contract identity;
- closed realized accounting.

## Explicit non-goals

This change adds no:

- repository pagination;
- market-data cache;
- provider batching endpoint;
- provider credential;
- HTTP/WebSocket transport;
- database write;
- live order execution;
- timer/polling loop;
- retry/fallback provider.

Provider-specific batching can be added later only behind the same freshness/identity semantics and with measured provider documentation.

## Verification

`scripts/test-paper-portfolio-freshness.mjs` now verifies:

- nine open positions receive exactly nine quote reads;
- maximum active read count is exactly four;
- all reads settle and active count returns to zero;
- newest-first portfolio ordering is unchanged;
- all-fresh accounting remains correct;
- the complete aggregate snapshot validates before any concurrent provider read;
- an invalid later aggregate produces zero provider reads;
- existing stale/future/unavailable, closed-no-read and provider-error tests continue to pass.
