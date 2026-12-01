# Broker derivative review cohorts v0.1

## Purpose

This checkpoint groups the currently filtered, validated derivative paper-review set into comparable cohorts without treating each strike as a separate performance product.

## Cohort identity

A cohort is defined by:

- verified underlying/name;
- expiry;
- instrument type: CE, PE or FUT.

Strike is deliberately excluded from cohort identity so nearby strikes within the same underlying/expiry/type can be reviewed together.

## Cohort metrics

Each cohort derives:

- archived result count;
- win/loss/breakeven counts and win rate;
- total and average simulated net scenario;
- average, best and worst net R;
- reviewed count and review-note coverage;
- long/short counts.

The same validated risk-normalized entry model powers R calculations.

## Scope

Cohorts receive the already filtered Paper Trades review set. Contract scope and active local review filters therefore apply before cohort calculation.

The cohort view does not mutate the journal, change portable backup scope, or alter report export semantics.

## Accounting boundary

Cohorts summarize **simulated paper-review history only**. They are not broker performance, audited returns, PaRRVA evidence, a recommendation ranking or account P&L.

No minimum sample size is interpreted as statistically meaningful; counts are shown explicitly so users can judge sample size.

## Execution boundary

No market request, broker request, WebSocket action, Supabase write, order action, automatic exit or Research publication is performed.

## Verification

Executable tests cover cohort identity, multi-strike aggregation, outcome/R metrics, note coverage, direction counts, ordering, empty state, tampered-entry rejection and duplicate identity rejection.
