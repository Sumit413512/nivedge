# Paper Open Proposal v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure proposal layer; no persistence or automatic opening enabled.

## Purpose

This slice connects the safe paper-entry market evaluation output to the existing paper open-command planner without applying state automatically.

The flow is now:

`paper request -> one fresh quote evaluation -> fill/wait/block result -> open proposal -> application service/CAS apply`

The proposal layer deliberately stops before persistence.

## Function

`buildPaperOpenProposal(aggregate, evaluation, input)`

Inputs:

- current paper aggregate;
- one `PaperEntryMarketEvaluationResult`;
- mutation ID;
- position ID;
- user paper plan.

Outputs:

### proposed

Returned only when the market evaluation status is `filled`.

The builder then calls the existing validated `planOpenPaperTradingMutation`, which rechecks:

- request state;
- request/fill binding;
- opportunity version;
- position direction;
- quantity;
- simulated entry fill;
- stop-loss relationship to the actual simulated fill;
- target relationship to the actual simulated fill;
- aggregate revision.

The result is a CAS-bound `PaperTradingMutation`.

It is still only a proposal.

### not_ready

Returned for normal non-fill states, including:

- market data unavailable;
- stale quote;
- future-dated quote;
- missing buy ask / sell bid;
- untouched limit;
- unsupported stop lifecycle;
- unsupported IOC lifecycle.

These are not converted into exceptions or fake fills.

## Why this boundary exists

A market quote should not directly mutate paper state.

Keeping proposal and apply separate makes it possible to:

- inspect the proposed state transition;
- preserve deterministic command fingerprints;
- preserve retry-safe CAS semantics;
- prevent stale writes;
- test market logic without persistence;
- keep provider failures separate from repository failures;
- avoid hidden automatic execution.

## Actual fill revalidation

The user's paper plan can be valid against the intended entry but invalid against the final simulated fill.

Example:

- intended entry: 100;
- stop loss: 95;
- simulated fill: 94.

For a long position, stop loss 95 is no longer below the actual simulated entry 94.

The proposal therefore fails closed through the existing domain open validation instead of opening an inconsistent paper position.

## Side-effect boundary

The proposal builder performs no:

- repository lookup;
- compare-and-set;
- database write;
- Supabase call;
- quote read;
- market-data HTTP;
- retry;
- timer/polling;
- broker call;
- live trading.

Only the existing retry-safe application service may apply the returned mutation.

## Security and isolation

No PlaceAI resource is referenced.

Issue #16 remains authoritative: durable NIVEDGE paper persistence cannot be enabled until a dedicated NIVEDGE-only persistence environment is verified.

## Verification

Regression coverage checks:

- unavailable market data -> `not_ready`;
- waiting quote state -> `not_ready`;
- unsupported order lifecycle -> `not_ready`;
- filled evaluation -> revision-bound open mutation;
- exact fill evidence retained;
- retry-safe operation fingerprint retained;
- wrong paper request fill rejected;
- plan invalid against actual simulated fill rejected;
- source contains no repository/provider/database/broker side effects.

The full CI chain must also pass existing execution, project-isolation, TypeScript, production build and runtime smoke tests.
