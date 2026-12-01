# Broker manual cash paper drafts v0.1

Reviewed: 2026-12-01. Scope: NIVEDGE broker-linked NSE/BSE cash planning.

## Goal

A connected Zerodha cash holding should remain useful even when NIVEDGE has no eligible published research setup for that symbol. The manual broker planner lets the user enter a hypothetical cash-share plan without turning those inputs into research, a fill, a broker order or durable account history.

## Supported scope

This first version is intentionally limited to reviewed NSE/BSE cash instruments. The broker context must pass the existing `exchange:symbol` validator.

NFO, BFO, MCX and CDS remain outside the manual planner because correct derivatives planning needs contract metadata such as lot size, multiplier and margin semantics. NIVEDGE does not reuse simple cash-share arithmetic for those segments.

## Manual planner

For a supported broker-linked cash instrument the user can enter:

- long or short direction;
- whole-number share quantity;
- hypothetical entry;
- stop loss;
- optional target;
- manually entered total fees;
- manually entered slippage per share;
- a journal note.

Risk/reward arithmetic reuses the existing paper-trading domain calculation. Direction-consistent stop/target validation is preserved. NIVEDGE does not fetch a market price to prefill these values.

## Session storage

Manual broker drafts use a separate browser-tab storage namespace from the existing options manual drafts:

`nivedge.broker-manual-paper-drafts.v1`

The storage layer:

- validates the complete draft schema;
- permits only supported NSE/BSE broker context;
- caps the tab at 30 broker drafts;
- replaces the existing draft for the same exchange:symbol rather than duplicating it;
- treats session-storage write failures as failures rather than claiming a save.

## Portable backup

Broker-linked manual drafts have their own JSON backup format:

- format: `nivedge-broker-paper-drafts`
- version: `1`
- maximum size: 128 KB

Restore validates every draft before writing anything, rejects duplicate instruments inside a backup, does not overwrite an existing session draft with the same instrument and preserves the 30-draft limit.

The broker backup is deliberately separate from the options-draft backup. Neither format is account sync, execution evidence or verified performance.

## Paper Trades boundary

Paper Trades can show all broker cash drafts or scope to the exact active broker instrument. Reopen carries the same validated broker context back to Trader.

A broker URL never filters or infers durable paper-account history. Durable account history remains based only on persisted paper-trading identity.

## Execution boundary

This feature adds no Zerodha order endpoint, no live-order permission, no account write, no automatic fill and no broker portfolio persistence. It is a manual paper-planning surface only.
