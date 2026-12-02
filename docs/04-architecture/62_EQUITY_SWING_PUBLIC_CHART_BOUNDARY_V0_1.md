# Equity Swing Public Chart Boundary v0.1

Date: 2026-12-02
Status: Reviewed implementation boundary
Scope: NSE/BSE cash-equity chart context and workflow continuity
Public quote feed: Not activated
Live execution: Disabled

## Reviewed identity path

The public Equity Swing workspace accepts only NSE or BSE cash identities that pass both existing NIVEDGE controls:

1. `readBrokerWorkflowInstrument(exchange:symbol)` validates the reviewed exchange and symbol shape.
2. `resolveTradingViewSymbol({ symbol, market })` produces a chart identity only for reviewed NSE/BSE cash mappings.

Unsupported exchanges, unsafe symbols, ambiguous cash symbols and derivative contracts fail closed.

The default fallback workspace is `NSE:INFY` with a daily chart interval.

## Chart meaning

The external TradingView widget is market context only.

The Equity Swing workspace may use reviewed chart intervals:
- `D` for daily;
- `W` for weekly.

The shared chart component retains its existing 15-minute default for other workspaces.

NIVEDGE must not copy external chart values into its own:
- last traded price;
- bid / ask;
- market depth;
- position P&L;
- paper fill;
- live fill.

Those fields remain unavailable unless a separately reviewed public market-data source or a user-scoped broker response supplies them with its own identity, authorization and freshness.

## Workflow continuity

A validated cash identity can be carried into:
- Trader;
- Research;
- Paper Trades.

The exact `exchange:symbol` is preserved through the existing broker workflow query contract.

This continuity does not imply a broker connection or execution permission.

## Corporate/event boundary

The first Equity Swing release does not activate:
- corporate-action feed;
- earnings/event calendar;
- fundamentals feed;
- public NSE/BSE LTP feed;
- public market depth;
- automatic setup aging;
- background equity alerts.

Unavailable data remains explicitly unavailable.

## Rehearsal boundary

When `NEXT_PUBLIC_APP_ENV=nivedge-product-rehearsal`, the TradingView widget remains disabled. The browser rehearsal must still verify:
- the NSE:INFY weekly workspace renders;
- the public quote state remains unavailable;
- market depth remains broker-scoped;
- the exact Research handoff is preserved;
- desktop and 360px mobile layouts fit without horizontal overflow.
