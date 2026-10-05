# Paper Trade List Presentation v0.1

Date: 2026-10-05  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Reusable presentation layer; deliberately unmounted until a dedicated NIVEDGE persistence source is verified.

## Purpose

This slice turns the existing freshness-bound `PaperPortfolioReadModel` into simple Indian-trader presentation data and a responsive reusable `PaperTradeListView`.

It complements the existing Paper Trade detail view with the list/history surface needed for:

- Open Trades;
- plans waiting for market data;
- Closed Trades / Trade History;
- Cancelled and Expired plans;
- paper portfolio summary.

No production route is mounted by this slice because issue #16 still blocks a verified NIVEDGE-only durable persistence source.

## Shared presentation formatting

`presentation-format.ts` centralizes:

- INR formatting with Indian grouping;
- normal Indian number grouping;
- percentages;
- IST date/time formatting;
- positive / negative / neutral P&L tone.

The Paper Trade detail presentation now reuses these functions so list and detail surfaces cannot drift into different formatting rules.

## Portfolio presentation

`createPaperTradePortfolioPresentation(...)` maps the existing portfolio read model into four explicit groups:

1. Open Trades
2. Waiting / Draft plans
3. Closed Trades
4. Cancelled / Expired history

The mapper does not read repositories or market providers. It only presents the already-controlled portfolio projection.

### Open Trades

A fresh mark can show:

- Net P&L to date;
- Entry;
- Stop Loss;
- Target;
- Last price;
- entry simulated charges;
- updated time in IST.

If market data is unavailable, stale or future-dated, current P&L remains unavailable and the UI explains why.

The presentation never estimates or invents current P&L.

If the fresh mark shows that Stop Loss or Target is reached, the list may explain that condition, but it explicitly says no exit is automatic.

### Closed Trades

Closed rows lead with Net P&L and retain separate:

- Gross P&L;
- simulated charges;
- Entry;
- Exit;
- exit reason;
- closed time.

This preserves the accounting rule that slippage is embedded in simulated fill price and charges are deducted separately.

### Waiting / Draft

No position or P&L is shown for Draft or Waiting plans.

Waiting copy explicitly states that no simulated position exists until approved market data produces a paper fill.

### Cancelled / Expired

Cancelled and Expired plans remain visible as history instead of disappearing from the trader record.

## Portfolio summary

The list presentation exposes:

- Open count;
- Waiting count;
- Closed count;
- Closed Net P&L;
- Current Net P&L;
- simulated charges to date.

Current Net P&L stays unavailable when any open trade lacks an approved fresh mark.

## UI behavior

`PaperTradeListView` uses trader-facing language only:

- Paper Trades
- Open Trades
- Waiting
- Trade History
- Stop Loss
- Net P&L
- Charges

The exact safety boundary remains visible:

`PAPER / SIMULATED — NO BROKER EXECUTION`

The empty state explicitly says NIVEDGE does not create sample positions or made-up P&L.

Desktop uses dense rows. Tablet and mobile progressively collapse into readable cards without requiring page-level horizontal scrolling.

## Side-effect boundary

This presentation slice performs no:

- repository lookup;
- database call;
- Supabase call;
- market-data read;
- broker call;
- simulated fill generation;
- automatic paper open/close;
- live trading.

## Mounting gate

The component remains reusable but unmounted.

A production Paper Trades route should be mounted only after:

1. a dedicated NIVEDGE-only persistence environment is verified;
2. authenticated user-scoped repository adapters exist;
3. route authorization is verified;
4. live data/portfolio error states are connected without fake fallback records.

Because the component is intentionally unmounted, browser QA for this slice is a regression check on the existing live routes. Visual behavior of the list itself is protected through its presentation/component regression test and responsive CSS source checks until the route mounting gate is cleared.

## Verification

The dedicated regression test verifies:

- all portfolio lifecycle groups;
- fresh-only open P&L;
- unavailable P&L explanation;
- net/gross/charges separation;
- BUY/SELL wording for positions;
- Draft / Waiting / Open / Closed / Cancelled / Expired labels;
- INR and IST formatting;
- responsive component source;
- exact paper-only boundary;
- explicit no-fake-data empty state;
- no Supabase, broker submission or raw failure text in the list UI.

The full CI chain must also pass existing execution, paper-trading, project-isolation, TypeScript, production build and runtime smoke checks before merge.
