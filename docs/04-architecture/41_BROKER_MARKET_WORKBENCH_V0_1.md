# Broker market workbench v0.1

Reviewed: 2026-12-01. Scope: private NIVEDGE Zerodha market-data workspace.

## Goal

Bring the broker-connected decision surfaces into one private workspace without collapsing different data sources into a single implied feed.

A verified Zerodha quote request now combines:

- the authenticated Zerodha full quote snapshot;
- Zerodha 5-level market depth;
- the existing authenticated live Zerodha WebSocket relay;
- a reviewed TradingView chart for supported NSE/BSE cash symbols;
- direct handoff to Trader, Research and Paper Trades using the same validated broker instrument identity.

## Source separation

Zerodha remains authoritative for the broker-connected snapshot, depth and live relay shown in the workspace.

TradingView is an external chart context only. The chart is labelled separately and is not described as Zerodha data, an execution price, a broker fill or account evidence. Provider timing and availability can differ.

## Mapping boundary

The workbench first validates the existing exchange:symbol broker context.

Reviewed public chart mapping remains limited to the existing NSE/BSE cash-symbol rules. Unsupported or ambiguous cash symbols fail closed instead of guessing a TradingView symbol.

NFO, BFO, MCX and CDS continue to show broker data without an external chart until reviewed contract-level chart mapping is available.

## Workflow continuity

The validated broker identity is carried to:

- Trader;
- Research;
- Paper Trades;
- the broker quote/depth route.

These links carry instrument context only. They do not grant broker permissions, persist a portfolio, create a fill or infer research.

## Execution boundary

The workbench adds no order endpoint, no order mutation, no automatic live-stream reconnect and no provider credential exposure in browser JavaScript.

Live order submission remains disabled.
