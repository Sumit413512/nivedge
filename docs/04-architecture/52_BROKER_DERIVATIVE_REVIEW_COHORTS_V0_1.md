# Broker derivative review cohorts v0.1

## Purpose

This checkpoint groups the currently filtered, validated derivative paper-review set into comparable cohorts without treating each strike as a separate performance product.

## Cohort identity

A strike-family cohort is defined by:

- exchange: NFO or BFO;
- verified underlying/name;
- expiry;
- instrument type: CE, PE or FUT.

Strike is deliberately excluded so nearby strikes within the same verified exchange/underlying/expiry/type can be reviewed together. If provider metadata has no underlying name, the exact verified symbol is used as the isolation key instead of inferring an underlying.

## Cohort metrics

Each strike-family cohort derives:

- archived result count;
- win/loss/breakeven counts and win rate;
- total and average simulated net scenario;
- average, best and worst net R;
- reviewed count and review-note coverage;
- long/short counts.

The same filtered set also exposes fixed comparison cohorts for:

- contract type: CE, PE, FUT;
- direction: long, short;
- exit method: manual, stop reached, target reached.

Each comparison shows sample count, win rate, average net scenario, average net R, simulated profit factor, average risk at simulated entry and review coverage. Empty cohorts remain visible as no-evidence states.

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

Executable tests cover exchange-safe cohort identity, multi-strike aggregation, CE/PE/FUT comparisons, direction and exit-method comparisons, outcome/R metrics, note coverage, ordering, empty/no-evidence states, tampered-entry rejection and duplicate identity rejection.
