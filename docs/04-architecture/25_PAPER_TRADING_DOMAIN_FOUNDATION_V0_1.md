# Paper Trading Domain Foundation v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Implementation candidate in PR #105; persistence remains blocked by dedicated NIVEDGE Supabase issue #16.

## Purpose

This slice moves NIVEDGE from presentation-only paper plans toward a real paper-trading domain without enabling live execution or inventing market data.

The domain is intentionally pure. It receives explicit timestamps, market-data references, simulated fill prices and quantities from callers. It performs no HTTP calls, database writes, timers, random generation or broker operations.

## Domain flow

1. `createPaperFollowRequest`
   - binds one user to one immutable opportunity version;
   - validates the canonical order draft;
   - validates a timezone-aware request window;
   - always begins in `draft`.

2. `preparePaperFollowForMarketData`
   - moves only `draft -> awaiting_market_data`;
   - requires an explicit caller-supplied timestamp inside the request window;
   - does not create a fill.

3. `createPaperFillEvidence`
   - permanently labels the record `executionMode: "paper"`;
   - requires a versioned simulation methodology;
   - requires a named market-data source reference;
   - requires whole positive quantity;
   - requires explicit timezone-aware reference and fill timestamps;
   - rejects fill timestamps earlier than their market-data reference;
   - normalizes human-readable assumptions.

4. `createPaperTradePlan`
   - validates long/short direction;
   - validates whole positive quantity;
   - validates entry, stop loss and optional target;
   - computes notional, risk, reward and risk/reward in one shared domain function.

5. `openPaperPosition`
   - requires `awaiting_market_data`;
   - revalidates stored request, plan and fill snapshots;
   - requires exact request/opportunity/direction/quantity binding;
   - requires entry market-data reference and fill timestamps inside the request window;
   - uses the simulated fill price as the actual paper entry, not the user's intended entry;
   - returns an `active` request and `open` paper position.

6. `markPaperPosition`
   - requires an open, runtime-validated position;
   - requires explicit mark methodology, market-data source, timestamp and price;
   - computes direction-aware unrealized P&L and percentage return;
   - reports only `none`, `stop_loss` or `target` trigger state;
   - does not auto-close the position.

7. `closePaperPosition`
   - revalidates request, open-position and exit-fill snapshots;
   - re-binds request, opportunity, instrument, direction and quantity;
   - rejects exit references earlier than position open;
   - records caller-supplied exit reason;
   - computes realized P&L and percentage return;
   - returns a `completed` request and `closed` position.

## Financial calculation rules

For a long position:

- unrealized/realized P&L = `(current or exit price - entry price) × quantity`.

For a short position:

- unrealized/realized P&L = `(entry price - current or exit price) × quantity`.

Percentage return:

- `P&L / (entry price × quantity) × 100`.

Paper-plan risk:

- `abs(intended entry - stop loss) × quantity`.

Paper-plan reward:

- `abs(target - intended entry) × quantity` when a target exists.

Risk/reward:

- `reward amount / risk amount`.

The domain does not round financial values. Presentation formatting is responsible for display rounding so stored calculations are not repeatedly rounded.

## Safety boundaries

This slice does **not**:

- create market prices;
- fetch market data;
- create fills merely because a user clicked Paper Trade;
- call a broker;
- use broker credentials;
- create live orders;
- share state with PlaceAI;
- mutate Supabase;
- persist paper accounts or positions;
- schedule background work;
- auto-close positions when a stop or target is crossed.

A stop/target mark is only a trigger observation. A closing simulated fill remains a separate explicit input so future simulation methodology can model latency, slippage and charges rather than pretending the trigger price was always executable.

## Persistence boundary

Durable Stage 4 persistence remains blocked until a dedicated NIVEDGE-only Supabase environment is verified.

Issue #16 remains authoritative:

- never apply NIVEDGE migrations to the contaminated PlaceAI-associated Supabase project;
- do not create paper-account tables in an unverified database;
- continue pure domain/read-model/test work independently.

When persistence is unblocked, stored request, fill and position records must be revalidated through these domain boundaries after read, not trusted solely because database columns are typed.

## Current UI integration

The existing `/trader` paper-plan form now uses `createPaperTradePlan` for:

- notional;
- risk amount;
- reward amount;
- risk/reward.

React still owns user input, friendly validation messages and session-local draft state. The financial calculation rules now live in the domain so later APIs, paper accounts and analytics can reuse the same source of truth.

## Test coverage

`test:paper-follow` covers:

- validated request creation;
- `draft -> awaiting_market_data`;
- whole positive quantities;
- paper-only execution mode;
- provenance and methodology;
- timezone-aware timestamp validation;
- fill chronology;
- malformed assumptions.

`test:paper-trading` covers:

- long/short plan math;
- open-position lifecycle;
- market-data-bound entry;
- long/short unrealized P&L;
- stop/target trigger detection;
- realized P&L;
- close lifecycle;
- stale entry/exit market references;
- request/position instrument mismatch;
- invalid state transitions.

Static domain guards prohibit hidden `Date.now`, randomness and `fetch()` inside paper-trading domain code.
