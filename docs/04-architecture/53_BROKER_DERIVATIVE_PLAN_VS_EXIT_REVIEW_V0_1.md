# Broker derivative plan-vs-exit review v0.1

## Purpose

This checkpoint compares each validated archived simulated derivative exit with the immutable saved entry/stop/target plan. It is a descriptive review surface, not a recommendation engine or broker-performance record.

## Exit patterns

Every validated closed simulation is classified into exactly one pattern:

- saved stop boundary exit;
- saved target boundary exit;
- manual exit while still inside the saved stop/target bounds;
- manual exit after the saved stop boundary had been crossed;
- manual exit after the saved target boundary had been crossed.

A missing target is never inferred. For a target-less plan, a manual exit can only remain inside the saved plan or cross the saved stop boundary.

The classification is direction-aware for long and short positions.

## Review metrics

The filtered review set derives:

- total and manual-exit sample counts;
- stop/target boundary exit counts;
- manual inside-plan and manual crossed-boundary counts;
- manual inside-plan and crossed-boundary ratios;
- target-defined count;
- average absolute and adverse simulated-entry deviation in verified ticks;
- average net R from the existing risk-normalized review model;
- review-note coverage.

The per-result table retains saved entry/stop/target, simulated entry/exit, exit pattern, entry deviation, net R and note count.

## Interpretation boundary

This view describes simulated plan-vs-exit behavior only. It does not label an exit as good/bad, disciplined/undisciplined, optimal/suboptimal or compliant/non-compliant.

Saved-boundary classification does not imply that an exit was automatically executed. The existing paper position lifecycle remains authoritative: stop/target reasons require the matching saved boundary, while manual exits may occur inside or beyond those bounds.

## Scope

The panel receives the already filtered Paper Trades review set. Contract scope and local review filters therefore apply first.

It does not mutate the journal, change portable backup scope, change filtered report export semantics or create a new account-history record.

## Execution boundary

No market request, broker request, WebSocket action, Supabase write, order action, automatic exit or Research publication is performed.

## Verification

Executable tests cover long/short stop and target boundaries, manual inside-plan exits, manual exits beyond stop/target, target-null behavior, entry-deviation/R reuse, note coverage, newest-first ordering, empty state, tampered-entry rejection and duplicate identity rejection.
