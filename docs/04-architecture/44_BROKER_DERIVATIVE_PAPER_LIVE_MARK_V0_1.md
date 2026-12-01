# Broker derivative paper live mark v0.1

Reviewed: 2026-12-01. Scope: private NIVEDGE broker workspace for verified Zerodha-linked NFO/BFO derivative paper drafts.

## Goal

Compare a saved derivative paper plan with authenticated Zerodha market data without turning that plan into a fill, position, broker order or durable performance record.

This release builds on:

- verified Zerodha contract metadata;
- lot-based derivative paper drafts;
- the existing manually started, one-instrument Zerodha full-mode WebSocket relay.

## Market-data sources

The paper monitor can use two read-only sources:

1. **Quote snapshot** — the on-demand Zerodha quote already fetched by the private broker page.
2. **Live stream tick** — a normalized tick already received by the existing secure Zerodha WebSocket relay.

No second broker WebSocket is opened for paper monitoring.

The live-stream component publishes a same-page browser event containing only:

- exchange:symbol instrument identity;
- provider instrument token;
- last price;
- browser receive time;
- relay receive time;
- optional exchange timestamp;
- the explicit boundaries `orderSubmission: "disabled"` and `persistence: "none"`.

No Zerodha API key or access token is placed in that event.

## Exact identity binding

A market mark is accepted only when both of these match the saved derivative draft:

- exact exchange:symbol identity;
- exact provider instrument token.

The monitor fails closed on an identity mismatch.

The saved draft itself is already bound to provider instrument token and exchange token from the verified daily instrument master.

## Scenario semantics

The saved paper entry remains an **intended entry**, not a fill.

For a matching market mark:

`price move from intended entry = direction-adjusted(mark - intended entry)`

`gross scenario P&L = price move × verified total contract units`

`net scenario after entered costs = gross scenario P&L - user-entered fees/slippage assumptions`

This is scenario arithmetic only. It is not:

- broker P&L;
- account P&L;
- a simulated fill;
- an opened paper position;
- margin;
- SPAN exposure;
- buying power;
- an execution instruction.

## Stop and target boundaries

The monitor reports one of:

- inside planned boundaries;
- stop boundary reached;
- target boundary reached.

Crossing a level does **not** create an automatic paper exit or broker order.

The UI also shows the remaining or exceeded price distance to stop and target.

## Live freshness

Live stream marks use the browser receive timestamp from the normalized event.

A live mark is considered fresh for 25 seconds. After that it is labeled stale.

The stale state does not reconnect automatically and does not mutate the saved draft. The existing broker stream remains manually controlled to avoid amplifying provider connection limits.

Quote snapshots remain explicitly static until the user refreshes the quote or starts the live stream.

## Session behavior

The monitor reads the existing session-only derivative draft. Saving a new or updated draft on the same page emits a local draft-change event so the monitor refreshes immediately.

No market mark is written back to session storage.

No mark history is persisted.

## Execution boundary

This release never:

- submits, modifies or cancels a Zerodha order;
- opens a broker position;
- creates a durable NIVEDGE paper position;
- assumes an entry fill;
- automatically exits at stop or target;
- persists live quote or stream marks;
- opens a second broker WebSocket for monitoring.

Live broker execution remains disabled.
