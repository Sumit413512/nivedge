# Broker derivative simulated position lifecycle v0.1

Reviewed: 2026-12-01. Scope: private NIVEDGE Zerodha-linked NFO/BFO paper workflow.

## Goal

Turn a verified derivative **plan** into a simulated position only after an explicit user action on fresh matching broker market evidence.

This lifecycle remains separate from:

- Zerodha orders and positions;
- broker margin and buying power;
- durable research-backed NIVEDGE Paper Trades;
- automatic stop/target execution.

## Why this is a separate session lifecycle

Broker-linked derivative drafts can represent arbitrary exact NFO/BFO contracts from the verified Kite instrument master.

The existing durable NIVEDGE Paper Trades lifecycle is research/opportunity-backed and should not infer an opportunity identity from a broker trading symbol.

This release therefore creates a dedicated session-only broker derivative paper-position record instead of weakening the durable account model.

## Entry requirements

A simulated entry requires all of the following:

- a valid saved broker derivative draft;
- exact exchange:symbol identity;
- exact provider instrument token;
- a positive market mark aligned to the verified provider tick size;
- market evidence no older than 25 seconds;
- market evidence not materially timestamped in the future;
- an entry fill that remains inside the saved stop/target boundaries;
- explicit user confirmation.

The simulated fill price is the current matching market mark.

The original draft entry remains the intended planning level and is not silently promoted to a fill.

## Position identity

Each session position stores an immutable copy of the derivative draft used when entry was confirmed, including:

- exchange;
- trading symbol;
- provider instrument token;
- provider exchange token;
- expiry;
- strike;
- instrument type;
- segment;
- lot size;
- tick size;
- direction;
- lots;
- planned stop and target;
- user-entered cost assumptions;
- contract-metadata retrieval timestamp.

Position IDs combine the exact draft identity and simulated entry timestamp.

Only one open simulated position is allowed per exact derivative draft identity in a browser tab.

## Entry evidence

Entry evidence records:

- exact instrument;
- provider instrument token;
- source: quote snapshot or live stream;
- observed market timestamp;
- simulated fill timestamp;
- simulated fill price.

No broker order ID exists because no broker order is submitted.

## Open-position marking

Open-position M2M is calculated from the **simulated entry fill**, not from the planned entry.

`gross paper M2M = direction-adjusted(current mark - simulated entry) × verified contract units`

A second informational value subtracts the saved draft's user-entered planning cost assumption:

`net scenario after plan costs = gross paper M2M - saved planning costs`

This is not broker P&L or account P&L.

## Exit behavior

Closing requires another explicit user action on fresh matching market evidence.

The close price is the current mark at confirmation time.

Exit reasons are:

- manual;
- stop_loss;
- target.

A stop-loss reason is accepted only when the current market mark actually reaches/crosses the saved stop.

A target reason is accepted only when the current market mark actually reaches/crosses the saved target.

Boundary crossings never close the session position automatically.

## Closed result

Closed records retain entry and exit evidence plus:

- gross simulated result;
- result after saved planning cost assumptions;
- explicit exit reason.

Derived results are recomputed when a stored session record is read. Tampered computed values are rejected.

## Storage

Positions use a dedicated session-storage namespace.

Properties:

- browser-tab lifetime;
- maximum 30 session records;
- open and closed positions supported;
- closed records may be removed;
- open positions cannot be deleted through the cleanup action;
- no automatic backup/restore in v0.1;
- no database persistence;
- no broker persistence.

The deliberate lack of portable position backup avoids presenting session simulations as durable account evidence.

## Paper Trades presentation

Paper Trades now shows three distinct broker-derived stages:

1. cash manual drafts;
2. derivative drafts;
3. derivative simulated positions.

The simulated position desk is visibly session-only and remains separate from the durable Paper Trades and journal section.

## Execution boundary

This release never:

- submits, modifies or cancels a Zerodha order;
- creates a Zerodha position;
- reserves or estimates broker margin;
- assumes a fill without explicit user confirmation;
- automatically exits at stop or target;
- converts a broker symbol into a durable opportunity identity;
- writes broker derivative positions into durable NIVEDGE account history;
- persists live market marks.

Live broker execution remains disabled.
