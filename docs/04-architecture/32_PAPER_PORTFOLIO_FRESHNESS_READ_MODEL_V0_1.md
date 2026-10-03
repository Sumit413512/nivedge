# Paper Portfolio Freshness Read Model v0.1

Date: 2026-10-03  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Read-only provider-injected portfolio projection; no durable persistence or real market-data vendor enabled.

## Purpose

This slice gives NIVEDGE a read-only portfolio model for:

- pending paper requests;
- cancelled/expired requests;
- open paper positions;
- closed paper positions;
- realized simulated P&L;
- freshness-bound unrealized simulated P&L.

It does not persist marks or positions.

## Function

`readPaperPortfolioFromMarketProvider(repository, provider, userId, evaluatedAt, policy)`

The function:

1. loads only the requested user's paper aggregates through the repository;
2. revalidates every aggregate and revision;
3. projects pending and terminal paper requests without market-data reads;
4. projects closed positions from validated stored paper exit evidence;
5. reads exactly one quote for each open paper position;
6. evaluates every quote through the shared market-data freshness policy;
7. calculates unrealized simulated P&L only for fresh quotes;
8. keeps stale/future/unavailable states explicit;
9. returns portfolio totals only when every open position has a fresh mark.

## Mark methodology

Fresh open positions use the validated quote `lastPrice` as the read-only mark price for v0.1.

This is a valuation mark, not an executable fill price.

Entry fills still follow the separate paper-fill policy using observed ask/bid where applicable.

The mark includes:

- methodology version;
- quote source reference;
- evaluation timestamp;
- quote freshness age;
- unrealized simulated P&L;
- unrealized return percentage;
- observed stop-loss/target trigger state.

No exit is automatically created from a stop/target observation.

## Fail-closed P&L rule

Realized simulated P&L from validated closed positions can be summed independently.

For open positions:

- all open marks fresh -> portfolio unrealized P&L may be summed;
- any stale mark -> portfolio unrealized P&L is null;
- any future-dated mark -> portfolio unrealized P&L is null;
- any unavailable mark -> portfolio unrealized P&L is null.

Therefore total P&L is also null whenever current unrealized P&L is not fully supported by fresh marks.

If there are no open positions, unrealized P&L is exactly zero.

This avoids presenting a mixed-freshness number as if it were current.

## Provider read rule

Market data is read only for open paper positions.

There is no quote read for:

- draft requests;
- awaiting-market-data requests without a position;
- cancelled requests;
- expired requests;
- closed positions.

Each open position performs exactly one explicit quote read in v0.1.

There is no:

- polling;
- retry loop;
- background refresh;
- provider fallback chain.

A later performance optimization may deduplicate quotes for identical instruments, but only after preserving the same freshness and source semantics.

## Error behavior

A provider exception propagates unchanged.

It is not converted into `market_data_unavailable`.

`market_data_unavailable` is reserved for a successful provider read that explicitly returns no quote.

A provider response for the wrong instrument still fails through the shared market-data identity check.

## State and persistence boundary

The read model performs no:

- compare-and-set;
- aggregate mutation;
- mark persistence;
- Supabase/database call;
- broker call;
- live trading;
- simulated entry/exit generation.

Mark-to-market calculations are ephemeral read results.

## Security and isolation

Repository access is user-scoped.

The read model additionally revalidates that every returned aggregate belongs to the requested user, so a faulty future adapter cannot silently leak another user's paper state.

No PlaceAI resource is referenced.

Issue #16 remains authoritative: durable NIVEDGE persistence cannot be enabled against the contaminated/PlaceAI-associated Supabase environment.

## Verification

Automated coverage includes:

- pending/open/closed lifecycle projection;
- one provider read per open position;
- no provider reads for closed/pending state;
- fresh quote unrealized P&L;
- stale quote blocking;
- future quote blocking;
- unavailable quote blocking;
- realized P&L retention;
- fail-closed portfolio totals;
- provider exception transparency;
- cross-user aggregate rejection;
- source guards against writes, broker calls, Supabase and polling.

The full NIVEDGE CI chain must also pass existing execution safeguards, project isolation, TypeScript, production build and runtime smoke before merge.
