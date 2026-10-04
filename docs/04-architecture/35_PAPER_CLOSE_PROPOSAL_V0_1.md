# Paper Close Proposal v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure proposal layer; no automatic paper close or persistence enabled.

## Purpose

This slice connects the safe paper-exit market evaluation output to the existing paper close-command planner without changing stored state automatically.

The flow is:

`open paper position -> one fresh exit quote evaluation -> exit fill/wait/block result -> close proposal -> application service/CAS apply`

The proposal layer deliberately stops before persistence.

## Function

`buildPaperCloseProposal(aggregate, evaluation, input)`

Inputs:

- current paper aggregate;
- one `PaperExitMarketEvaluationResult`;
- mutation ID.

Outputs:

### proposed

Returned only when the exit evaluation status is `filled`.

The builder derives the close command from the filled result:

- exit evidence comes from the market evaluation;
- exit reason comes from the market evaluation;
- mutation ID comes from the caller.

It then calls the existing `planClosePaperTradingMutation`.

That planner revalidates:

- aggregate/request/position consistency;
- active request state;
- open position state;
- paper request ID binding;
- quantity binding;
- exit evidence chronology;
- exit price;
- exit reason;
- realized P&L;
- aggregate revision;
- retry-safe operation fingerprint.

The result is still only a revision-bound CAS mutation proposal.

### not_ready

Returned for normal non-fill exit states, including:

- market data unavailable;
- stale quote;
- future-dated quote;
- stop loss not reached;
- target not reached;
- missing bid/ask;
- target not configured.

These states are not converted into errors, fake fills or forced closes.

## Why the exit reason is not accepted separately

A filled exit evaluation already carries the reason that produced the simulated exit evidence.

The proposal builder therefore does not accept another independent exit-reason input.

This prevents a caller from evaluating one reason and persisting a different reason accidentally.

## P&L boundary

Realized P&L is not trusted from the caller.

The close planner/domain recomputes the closed position from:

- validated entry price;
- validated exit evidence;
- position direction;
- quantity.

This keeps financial calculation logic centralized in the paper-trading domain.

## Side-effect boundary

The proposal builder performs no:

- repository lookup;
- compare-and-set;
- database write;
- Supabase call;
- market-data read;
- provider HTTP;
- retry;
- timer/polling;
- broker call;
- live trading;
- automatic paper close.

Only the existing retry-safe application service may apply the returned mutation.

## Security and isolation

No PlaceAI resource is referenced.

Issue #16 remains authoritative: durable NIVEDGE paper persistence cannot be enabled until a dedicated NIVEDGE-only persistence environment is verified.

## Verification

Regression coverage checks:

- unavailable exit market data -> `not_ready`;
- trigger not reached -> `not_ready`;
- unsupported exit lifecycle -> `not_ready`;
- filled evaluation -> revision-bound close mutation;
- realized P&L recomputed by existing domain logic;
- exit fill evidence retained semantically;
- retry-safe operation fingerprint retained;
- wrong paper request exit evidence rejected;
- already-closed position cannot be closed again;
- source contains no repository/provider/database/broker side effects.

The full CI chain must also pass existing execution safeguards, project isolation, TypeScript, production build and runtime smoke tests before merge.
