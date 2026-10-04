# Paper Cost-Adjusted P&L v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Derived accounting/read-model layer; no persistence or live execution changes.

## Purpose

Paper fills can now carry optional simulated execution-friction evidence:

- adverse slippage;
- fixed simulated charge;
- turnover-based simulated charge.

The paper position and portfolio layers previously exposed gross P&L only.

This slice adds explicit cost-adjusted paper P&L without changing the meaning of existing gross fields.

## Accounting rule

Slippage is already reflected in `simulatedFillPrice`.

Therefore:

`gross P&L = P&L from simulated entry/exit prices`

already includes the price impact of slippage.

Cost-adjusted P&L must subtract only:

`executionFriction.totalSimulatedCharges`

It must NOT subtract:

`executionFriction.totalExecutionFriction`

because that also contains `slippageCost` and would count slippage twice.

## Fill charge extraction

`paperFillSimulatedCharges(fillEvidence)`

returns:

- `executionFriction.totalSimulatedCharges` when friction evidence exists;
- `0` for legacy/zero-friction fills.

The fill evidence is revalidated before charges are read.

## Open position accounting

For an open position:

- gross unrealized P&L uses the slippage-adjusted entry price and current fresh mark;
- entry simulated charges are already known;
- future exit charges are not known and are never guessed.

The paper mark therefore exposes:

- `unrealizedPnl` — existing gross value;
- `unrealizedReturnPct` — existing gross return;
- `entrySimulatedCharges`;
- `unrealizedPnlAfterKnownCharges`;
- `unrealizedReturnPctAfterKnownCharges`.

The phrase “after known charges” is deliberate. It is not a final net result because the future exit has not happened.

## Closed position accounting

For a closed paper position the domain derives:

- gross realized P&L;
- gross realized return;
- entry simulated charges;
- exit simulated charges;
- total simulated charges;
- realized P&L after simulated charges;
- realized return after simulated charges.

Both entry and exit fill evidence are revalidated before cost accounting.

## Portfolio projection

Existing gross portfolio fields remain unchanged:

- `realizedPnl`;
- `unrealizedPnl`;
- `totalPnl`.

New additive fields are:

- `closedTradeSimulatedCharges`;
- `realizedPnlAfterSimulatedCharges`;
- `openEntrySimulatedCharges`;
- `unrealizedPnlAfterKnownCharges`;
- `totalPnlAfterKnownCharges`.

If any open position lacks an approved fresh market mark:

- gross `unrealizedPnl` remains `null`;
- `unrealizedPnlAfterKnownCharges` also remains `null`;
- both gross and cost-adjusted portfolio totals remain `null`.

No stale quote is converted into current P&L.

## Backward compatibility

Legacy fills with no execution-friction evidence have zero simulated charges.

For those fills:

- cost-adjusted P&L equals gross P&L;
- existing fields preserve their original meaning;
- callers can migrate to the new fields progressively.

## Financial-safety boundary

This slice does not claim the simulated charges match:

- Zerodha charges;
- Upstox charges;
- Dhan charges;
- exchange fees;
- STT;
- GST;
- stamp duty;
- SEBI charges;
- any other statutory or broker-specific schedule.

The charges are versioned simulation assumptions only.

A broker/statutory fee model must be introduced as a separately reviewed policy if needed later.

## Side-effect boundary

This slice performs no:

- provider read;
- database write;
- Supabase call;
- broker call;
- live execution;
- paper fill creation;
- polling;
- retry;
- automatic close/open.

It only derives accounting values from already validated paper state and already recorded friction evidence.

## Verification

Regression coverage verifies:

- slippage-adjusted fill prices contribute to gross P&L;
- simulated charges are subtracted exactly once;
- slippage is not double-counted;
- open positions subtract only known entry charges;
- closed positions subtract entry + exit simulated charges;
- legacy fills preserve zero-charge compatibility;
- row-level and portfolio-level cost-adjusted values reconcile;
- provider reads remain one per open position in the portfolio read model.

Issue #16 remains authoritative: durable NIVEDGE persistence stays blocked until a dedicated NIVEDGE-only persistence environment is verified.
