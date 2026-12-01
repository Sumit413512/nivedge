# Broker derivative review scope comparison v0.1

## Purpose

This checkpoint compares the currently filtered derivative paper-review subset with the complete validated review scope already selected by the broker-contract context. It is a descriptive subset comparison, not a ranking, recommendation, significance test or causal claim.

## Population binding

The full review scope is the baseline. The current filtered result is the selected subset.

Every entry in both populations is revalidated through the durable derivative journal parser. The selected population must be an exact identity-and-snapshot subset of the baseline. An entry outside the baseline, a conflicting snapshot or duplicate identity fails closed.

## Metrics

Both populations derive the same bounded paper-review metrics:

- sample count;
- simulated win rate;
- average net R;
- average simulated holding duration;
- review-note coverage;
- average absolute entry deviation in verified ticks;
- average adverse entry deviation in verified ticks;
- manual-exit rate beyond a saved stop/target boundary.

The comparison exposes selected minus baseline arithmetic deltas only when both populations are non-empty.

## Interpretation boundary

A delta is not an improvement score. The selected subset may be smaller, user-chosen and non-representative. No statistical significance, causality, predictive value, quality score, optimization claim or broker performance claim is inferred.

The panel should be shown only when local review filters actually reduce the full review scope. Sorting alone does not create a distinct comparison population.

## Scope and mutation boundary

The comparison consumes the same validated full-scope and filtered entries already held by Paper Trades. It does not alter:

- review filters;
- journal history or notes;
- filtered report export;
- portable backup/restore;
- account history.

## Execution boundary

Comparison performs no market request, WebSocket action, Supabase write, broker request, order action, automatic exit or Research publication. Live broker execution remains disabled.

## Verification

Executable tests cover exact subset binding, selected share, normalized metrics and deltas, identical/empty populations, out-of-scope selection rejection, conflicting snapshot rejection and duplicate identity rejection.
