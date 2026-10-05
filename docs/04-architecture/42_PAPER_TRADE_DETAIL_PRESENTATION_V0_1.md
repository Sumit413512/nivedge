# Paper Trade Detail Presentation v0.1

Date: 2026-10-05  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Reusable presentation layer; deliberately not mounted to a production route until dedicated NIVEDGE persistence is verified.

## Purpose

The paper engine now has a composite owner-scoped detail read model that combines:

- paper request lifecycle;
- immutable setup snapshot;
- open/closed position state;
- centralized gross/charges/net accounting;
- independent append-only journal history.

This slice converts that technical read model into a simple trader-facing presentation contract and reusable responsive UI.

## Trader language

The presentation uses familiar terms:

- Paper Trade
- Open / Closed / Draft / Cancelled / Expired
- Waiting for market data
- Entry
- Stop Loss
- Target
- Quantity
- Gross P&L
- Net P&L
- Total charges
- Original Setup
- Source
- Journal
- Plan note / Trade update / Review note

It deliberately avoids exposing implementation terms such as repository, CAS, read model, provenance, evidence passport or decision intelligence in the user-facing component.

## Indian-market presentation

Presentation formatting is centralized in `trade-detail-presentation.ts`:

- money uses INR / Indian number grouping;
- timestamps use Asia/Kolkata and display IST;
- positive/negative P&L receives semantic tone only;
- status labels are mapped from domain state rather than recreated ad hoc in JSX.

This keeps market-specific presentation behavior in one place instead of scattering formatting assumptions through components.

## Open position rule

The composite detail read model intentionally performs no market-data read.

Therefore an open trade detail view MUST NOT fabricate current P&L.

The presentation shows:

> Current P&L —

with an explicit explanation that current P&L is shown only when a fresh market price is available.

The freshness-bound portfolio read model remains the approved source for current open-position marks.

## Closed position accounting

For a closed trade the presentation leads with `Net P&L` while still exposing:

- entry price;
- exit price;
- stop loss;
- target;
- entry simulated charges;
- total simulated charges;
- gross P&L;
- net return;
- exit reason.

Net P&L is read from the centralized paper accounting projection; the UI does not recompute financial results.

## Setup history

The view displays the immutable setup snapshot already captured by the paper engine:

- setup version;
- source label / expert display name;
- snapshot capture time;
- exact opportunity version reference.

Later edits to marketplace content cannot rewrite the paper-trade setup shown here.

## Journal

The component distinguishes:

- no persisted journal yet;
- one or more persisted trade notes.

Journal entry kinds are mapped to simple labels:

- `plan_note` -> Plan note
- `management_note` -> Trade update
- `review_note` -> Review note

The presentation is read-only. It does not create or append journal entries.

## Safety boundary

The component always retains the exact label:

`PAPER / SIMULATED — NO BROKER EXECUTION`

It performs no:

- repository read/write;
- Supabase/database access;
- market-data request;
- provider HTTP;
- paper fill/open/close;
- broker action;
- live trading;
- timer/polling;
- automatic retry;
- PlaceAI access.

## Why the component is not mounted yet

Issue #16 still blocks durable NIVEDGE persistence because the previously associated Supabase project contains PlaceAI artifacts.

Mounting a Paper Trade history/detail route without a verified owner-scoped persistence source would either create a fake experience or tempt the product to use the contaminated database.

Therefore this slice prepares the UI contract now while preserving the isolation boundary.

## Verification

The dedicated presentation regression suite checks:

- active -> Open mapping;
- awaiting market data -> understandable waiting state;
- BUY/SELL presentation;
- no fabricated open current P&L;
- Stop Loss wording;
- immutable setup version/source exposure;
- journal unavailable state;
- closed Net P&L;
- separate simulated charges;
- journal label mapping;
- IST timestamps;
- exact paper-only safety label;
- absence of banned AI/compliance jargon and raw `Request failed` text.

The design invariant suite also guards responsive mobile styling and user-facing hierarchy.

The full CI chain must pass TypeScript, all existing execution/paper safety tests, production build and runtime smoke before merge.
