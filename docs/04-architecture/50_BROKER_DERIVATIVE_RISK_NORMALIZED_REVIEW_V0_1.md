# Broker derivative risk-normalized review v0.1

## Purpose

Raw simulated rupee outcomes are difficult to compare across derivative contracts and position sizes. This checkpoint adds a risk-normalized review over validated archived NFO/BFO paper results without claiming broker performance, audited returns or live execution evidence.

## Per-result metrics

For every validated closed simulated position:

- **risk at simulated entry** = distance from the actual simulated entry fill to the saved stop × verified total units + the saved paper cost assumption;
- **net R** = validated net simulated result after saved paper costs ÷ risk at simulated entry;
- **target R** = target outcome after saved paper costs ÷ risk at simulated entry when a target exists;
- **absolute entry deviation** = absolute difference between planned entry and simulated entry, expressed in verified contract ticks;
- **adverse entry deviation** = direction-aware entry difference in ticks, where positive means the simulated entry was worse than the saved intended entry and negative means better.

This intentionally distinguishes the actual simulated entry fill from the originally saved intended entry.

## Aggregate metrics

The review derives:

- average, best and worst net R;
- total and average risk at simulated entry;
- simulated net profit factor when at least one loss exists;
- target-defined count and average target R;
- average absolute and direction-aware adverse entry deviation in ticks.

Profit factor is unavailable rather than rendered as infinity when no simulated loss exists.

## Evidence boundary

All inputs are re-decoded through the durable derivative journal parser before calculation. Cost assumptions, contract lot size/tick size, provider contract identity and closed-result arithmetic therefore retain the existing fail-closed validation boundary.

The model does not have intratrade price paths, so it does **not** fabricate MAE, MFE, path-dependent drawdown, realized broker slippage, margin utilization or execution-quality claims.

## Execution and regulatory boundary

These are risk-normalized **paper-review metrics only**. They are not broker P&L, tax records, audited returns, PaRRVA evidence, Research performance claims or investment recommendations.

No market request, broker request, WebSocket action, Supabase write, order submission, modification, cancellation or automatic exit is performed.

## Verification

Executable tests cover long and short simulated positions, intended-vs-simulated entry deviation, risk at simulated entry, net R, target R, aggregate R expectancy, profit factor, no-target/no-loss states, tampered-result rejection and duplicate identity rejection.
