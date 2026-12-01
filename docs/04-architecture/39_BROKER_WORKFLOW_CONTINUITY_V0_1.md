# Broker workflow continuity v0.1

Reviewed: 2026-12-01. Scope: NIVEDGE Development Zerodha portfolio → trader/research/paper-plan handoff.

## Goal

A broker holding or position should not become a dead-end table row. This change carries a validated Zerodha `exchange:symbol` identity from the read-only broker workspace into the NIVEDGE chart, research and eligible paper-planning workflow.

## Separate context boundary

The existing options workflow accepts only reviewed index underlyings such as NIFTY, BANKNIFTY and FINNIFTY. Broker holdings can contain arbitrary cash and derivative symbols, so they do not reuse or weaken that options parser.

Broker-linked navigation uses its own fail-closed context:

- reviewed exchanges: NSE, BSE, NFO, BFO, MCX and CDS;
- one normalized `exchange:symbol` value;
- bounded symbol length and character validation;
- malformed, unreviewed or ambiguous values are rejected.

If broker context is present, trader and research routes do not also accept an options-underlying context from the same request.

## Portfolio handoffs

Each valid holding or position can expose:

- current Zerodha quote/depth through the existing fresh-TOTP read-only control plane;
- NIVEDGE chart workspace;
- NIVEDGE Research scoped to the exact market + symbol;
- the paper-plan section for an eligible published setup.

The largest displayed exposure receives the same workflow shortcuts.

## Chart behavior

The existing reviewed TradingView mapping remains authoritative. NSE/BSE cash symbols can render through that reviewed mapping. Other broker segments are not guessed; their chart fails closed while the exact broker instrument remains selected for research and eligible setup matching.

## Research and paper planning

Research filters eligible published records by both market and symbol for broker-linked context. When a matching non-neutral published idea exists, the Research → Paper Plan link retains both the published idea ID and the broker instrument identity.

If no eligible published setup exists, the trader paper section stays disabled and explicitly says NIVEDGE will not invent direction, entry, stop or target.

## Execution boundary

This is navigation and analysis continuity only. It adds no broker order endpoint, no account write, no portfolio persistence and no automatic execution. Zerodha remains read-only and paper planning remains separate from live broker execution.
