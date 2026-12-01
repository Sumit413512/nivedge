# Broker derivative review analytics v0.1

## Purpose

This checkpoint adds review analytics over the already validated durable browser journal for closed simulated NFO/BFO positions. It is a learning/review surface, not a broker-account performance surface.

## Metrics

For the current visible review scope the pure analytics model derives:

- win / loss / breakeven counts from validated net scenario values;
- win rate using all archived closed simulations in the scope as the denominator;
- total and average net scenario after the saved planning-cost assumption;
- best and worst individual net scenario;
- average simulated holding duration;
- explicit simulated exit-reason mix: manual, stop reached, target reached;
- long/short review counts and net scenario totals without interpreting direction as a recommendation;
- review-note coverage: archived results carrying at least one note, total note count and coverage ratio;
- a chronological cumulative review sequence;
- maximum drawdown from the prior peak of that sequence.

## Important accounting boundary

The cumulative sequence is not an equity curve. Archived simulations may overlap in time, may use independent assumptions, and are not broker fills, account cash flows, margin usage or a tax ledger.

No metric is represented as audited performance, broker P&L, investment return or a Research performance claim.

## Validation

Analytics accepts only entries that pass the existing durable-journal decoder. Tampered closed-result arithmetic, invalid contract snapshots, duplicate journal identities and invalid holding chronology fail closed before statistics are calculated.

## Execution boundary

No market request, WebSocket, Supabase write or broker API is called. No order, stop, target or position lifecycle action is triggered by analytics.

## Verification

Executable tests cover mixed win/loss outcomes, long/short direction totals, all exit reasons, review-note coverage, arithmetic, holding time, chronological ordering, cumulative scenario, sequence drawdown, empty state, tampered-result rejection and duplicate identity rejection.
