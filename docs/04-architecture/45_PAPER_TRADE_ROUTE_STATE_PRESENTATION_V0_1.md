# Paper Trade Route-State Presentation v0.1

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Reusable route-state presentation; production `/paper-trades` route remains deliberately unmounted.

## Purpose

This slice adds the user-facing state layer that a future authenticated Paper Trades route can use after calling the route-facing read loader.

It does not mount a route and does not create any persistence, authentication or market-data adapter.

The layer renders the difference between:

- persistence not configured;
- persistence environment not verified;
- market data unavailable while persisted history is available;
- paper trade not found;
- successfully loaded portfolio;
- successfully loaded trade detail.

These states must remain distinct because they represent different product and safety conditions.

## Persistence unavailable is not an empty portfolio

A storage failure or unverified environment must never be rendered as “you have no trades.”

That would hide an infrastructure/safety problem behind a normal product empty state.

The route-state component therefore renders explicit blocked states:

### environment_unverified

User-facing message:

`Paper Trades are not available yet.`

The copy explains that NIVEDGE is waiting for its own verified trade-storage environment and will not load paper-trade history from an unverified source.

### not_configured

User-facing message:

`Paper Trade storage is not connected yet.`

The copy explains that durable storage is not connected and that NIVEDGE will not substitute sample trades or made-up P&L.

Both states retain the exact boundary:

`PAPER / SIMULATED — NO BROKER EXECUTION`

## Market data unavailable

Persistence and market data are independent.

If durable paper history can be read but current market data is unavailable:

- real saved history remains visible;
- closed results remain visible;
- waiting/draft/cancelled/expired states remain visible;
- open trades remain identifiable;
- current open-trade P&L remains unavailable;
- current total portfolio P&L remains unavailable when a fresh mark is required.

The UI therefore shows a visible notice:

`Current market price is unavailable.`

It explicitly states that current open P&L stays hidden while existing history remains unchanged.

## Not-found privacy boundary

Unknown and cross-user request IDs are already masked as `not_found` by the owner-scoped read layer.

The route-state UI preserves that privacy boundary.

It displays only:

`Paper trade not found.`

It does not reveal:

- whether a trade exists for another user;
- another user's account identity;
- repository details;
- authorization internals;
- persistence environment details.

This prevents the presentation layer from undoing the repository/read-model ownership masking.

## Ready states

The route-state component does not create another Paper Trade view.

It reuses:

- `PaperTradeListView` for a loaded portfolio;
- `PaperTradeDetailView` for loaded detail.

This keeps one presentation source of truth for INR/IST formatting, trade status wording, simulated P&L, charges and Paper Trade safety labels.

## Responsive product behavior

The blocked/not-found/market-data notices use the same restrained fintech visual language as the existing Paper Trades views.

Dedicated mobile rules at `max-width: 620px`:

- reduce card padding;
- stack the paper-only boundary vertically;
- stack the market-data notice vertically;
- keep text readable without page-level horizontal scrolling.

## Side-effect boundary

`paper-trade-route-state.tsx` performs no:

- Supabase client creation;
- database access;
- authentication lookup;
- cookie/header reads;
- market-data request;
- provider HTTP;
- persistence mutation;
- broker call;
- live-order submission;
- simulated fill generation;
- timers/polling;
- wall-clock reads.

It consumes only the result of the existing route-facing read loader.

## Mounting gate remains closed

This slice does **not** add `src/app/paper-trades`.

The production route remains blocked until all of the following are true:

1. a dedicated NIVEDGE-only persistence environment is verified;
2. durable Paper Trading and journal adapters preserve owner scope, CAS and replay semantics;
3. server authentication is verified against that NIVEDGE environment;
4. route assembly passes the verified identity into the read loader;
5. browser authorization tests prove one user cannot read another user's Paper Trades;
6. production deployment and mobile/desktop route QA pass.

Issue #16 remains authoritative. A PlaceAI-associated Supabase project must never be used for NIVEDGE.

## Verification

The dedicated route-state regression test verifies:

- unverified and unconfigured storage have distinct messages;
- storage failure never becomes a fake empty portfolio;
- market-data unavailability hides current P&L but preserves history;
- not-found wording does not leak account/trade ownership details;
- ready portfolio/detail states reuse established views;
- exact paper-only boundary remains present;
- responsive mobile styling exists;
- no Supabase/auth/provider/broker/runtime activation exists in the presentation layer;
- `src/app/paper-trades` remains absent.

The full NIVEDGE CI chain must still pass TypeScript, all existing execution/paper safety checks, production build and runtime smoke before merge.
