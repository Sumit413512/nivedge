# Broker portfolio intelligence v0.1

Reviewed: 2026-12-01. Scope: NIVEDGE Development read-only Zerodha portfolio workspace.

## Goal

Turn the existing on-demand holdings and positions response into a clearer broker-connected terminal view without persisting broker portfolio data and without enabling broker execution.

## Derived intelligence

NIVEDGE derives the following only from the current normalized Zerodha portfolio response:

- holdings cost value and current market value;
- holdings P&L, positions P&L and combined broker P&L;
- gross displayed exposure using absolute last price × quantity;
- net displayed value using signed last price × quantity;
- positive, negative and flat returned-row counts;
- largest displayed exposure and its share of gross displayed exposure;
- gross displayed exposure split by exchange.

The calculation fails closed if the supplied rows contain invalid or non-finite values. The broker response remains the source of truth; no price, P&L or exposure is fabricated.

## Important risk boundary

Displayed exposure is intentionally labelled as a simple orientation metric. For derivatives it is not futures contract notional, margin, option delta exposure, VaR, stress loss or any other broker/risk-engine measure. It must not be interpreted as an execution or investment recommendation.

## Instrument drill-down

Supported broker rows can deep-link back into the existing broker quote/depth workspace. The link keeps the portfolio refresh requested and asks the existing server-side broker control plane for the selected exchange:symbol snapshot. The existing fresh-TOTP, reviewed-exchange and read-only controls still apply.

## Persistence and execution boundary

This feature adds no database write, no background portfolio polling and no provider order endpoint. Zerodha credentials remain server-side. Live order submission, modification and cancellation remain disabled.
