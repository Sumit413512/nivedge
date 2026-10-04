# Paper Net P&L Accounting v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Derived accounting/read-model layer; no persistence schema change or live fee integration enabled.

## Purpose

This slice makes paper performance accounting explicit after execution friction was added to simulated fills.

The accounting model separates:

- gross P&L;
- simulated charges;
- net P&L.

It does not silently redefine the existing `realizedPnl`, `unrealizedPnl` or `totalPnl` fields.

Those existing portfolio fields remain gross-P&L compatibility aliases.

## Critical slippage rule

Paper execution slippage is already embedded in:

- simulated entry fill price;
- simulated exit fill price.

Therefore gross P&L already includes the effect of slippage.

Net P&L must deduct only:

`PaperFillEvidence.executionFriction.totalSimulatedCharges`

It must NOT deduct:

`totalExecutionFriction`

because `totalExecutionFriction` includes slippage cost and would double-count slippage.

This rule is protected by automated tests and a source invariant.

## Derived accounting

The implementation intentionally derives accounting from validated fill evidence instead of adding duplicated stored accounting fields to `PaperPosition`.

Benefits:

- no migration required;
- no stale duplicated P&L totals;
- no disagreement between stored totals and authoritative fills;
- legacy no-friction fills remain valid;
- dedicated NIVEDGE persistence remains blocked safely by issue #16.

## Open paper position accounting

For an open paper position with a fresh mark:

### Gross unrealized P&L

Derived from:

- slippage-adjusted simulated entry price;
- current approved mark price;
- direction;
- quantity.

### Entry simulated charges

Known from the entry fill evidence.

If the entry fill has no execution-friction evidence, charges are zero for backward compatibility.

### Net P&L to date

`gross unrealized P&L - entry simulated charges`

This is explicitly named “to date”.

It does NOT estimate a future exit charge because no exit fill exists yet.

## Closed paper position accounting

For a closed paper position:

### Gross realized P&L

Derived from:

- slippage-adjusted simulated entry price;
- slippage-adjusted simulated exit price;
- direction;
- quantity.

### Simulated charges

Derived separately from:

- entry fill simulated charges;
- exit fill simulated charges.

### Net realized P&L

`gross realized P&L - entry simulated charges - exit simulated charges`

Net return percentage uses the same validated simulated entry notional denominator used by existing paper-return semantics.

## Portfolio read model

The paper portfolio now exposes explicit fields while preserving the previous gross aliases.

### Closed-trade row

- `realizedPnl` — backward-compatible gross alias;
- `realizedReturnPct` — backward-compatible gross alias;
- `grossRealizedPnl`;
- `grossRealizedReturnPct`;
- `entrySimulatedCharges`;
- `exitSimulatedCharges`;
- `totalSimulatedCharges`;
- `netRealizedPnl`;
- `netRealizedReturnPct`.

### Fresh open-trade mark

- `unrealizedPnl` — backward-compatible gross alias;
- `unrealizedReturnPct` — backward-compatible gross alias;
- `grossUnrealizedPnl`;
- `grossUnrealizedReturnPct`;
- `entrySimulatedCharges`;
- `netPnlToDate`;
- `netReturnPctToDate`.

### Portfolio summary

- `realizedPnl` — backward-compatible gross alias;
- `unrealizedPnl` — backward-compatible gross alias;
- `totalPnl` — backward-compatible gross alias;
- `grossRealizedPnl`;
- `realizedSimulatedCharges`;
- `netRealizedPnl`;
- `grossUnrealizedPnl`;
- `openEntrySimulatedCharges`;
- `netUnrealizedPnlToDate`;
- `grossTotalPnl`;
- `simulatedChargesToDate`;
- `netTotalPnlToDate`.

## Freshness rule

Current mark-dependent values remain fail-closed.

If any open paper trade lacks an approved fresh quote:

- gross unrealized portfolio P&L is `null`;
- net unrealized P&L to date is `null`;
- gross total P&L is `null`;
- net total P&L to date is `null`.

Known incurred simulated charges remain available because they come from already-recorded paper fills rather than current market quotes.

## Claims boundary

Simulated charges remain policy assumptions only.

They are not claimed to be exact:

- Zerodha brokerage;
- Upstox brokerage;
- Dhan brokerage;
- STT;
- GST;
- exchange transaction charges;
- stamp duty;
- SEBI fees;
- any live broker/statutory fee schedule.

A future live-fee model must use a separately versioned and sourced policy.

## Side-effect boundary

The accounting layer performs no:

- provider read;
- repository write;
- compare-and-set;
- database/Supabase access;
- broker call;
- live execution;
- polling;
- timers;
- automatic paper open/close.

It is a pure derived calculation over validated paper state.

## Verification

Dedicated accounting coverage verifies:

- gross open P&L;
- entry charges;
- net open P&L to date;
- gross closed P&L;
- entry + exit simulated charges;
- net realized P&L;
- legacy no-friction fills produce zero charges;
- slippage is not deducted twice;
- malformed friction evidence fails closed.

Portfolio integration coverage verifies one open and one closed friction-aware paper trade aggregate to:

- correct gross realized P&L;
- correct gross unrealized P&L;
- correct incurred simulated charges;
- correct net realized P&L;
- correct net P&L to date;
- correct combined gross/net totals;
- legacy summary fields remain gross aliases.

The full CI chain must also pass existing execution/reconciliation safeguards, project isolation, TypeScript, production build and runtime smoke tests before merge.
