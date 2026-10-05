# Paper Trade Detail Read Model v0.1

Date: 2026-10-05  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Persistence-neutral composite read boundary; no production database adapter enabled.

## Purpose

NIVEDGE now has independent, validated persistence contracts for:

- the paper request + position lifecycle aggregate; and
- the append-only paper journal aggregate.

This slice adds the missing read-side composition needed by a future Paper Trade detail/history screen.

`readPaperTradeDetail(...)` combines the two owner-scoped repositories into one projection without creating a second source of truth.

## Inputs

The read model requires:

- `PaperTradingRepository`;
- `PaperJournalRepository`;
- exact `userId`;
- exact paper `requestId`.

The lifecycle aggregate is read first. If it is absent, the result is `not_found` and journal state is not probed.

This avoids leaking whether journal data exists for a request that the lifecycle repository does not expose to the caller.

## Projection

The resulting detail projection contains:

- owner ID;
- lifecycle aggregate revision;
- paper request status and immutable opportunity-version identity;
- canonical instrument symbol/market/side/quantity;
- request creation/expiry/terminal timestamps;
- canonical `PaperSetupSnapshot` when present;
- open or closed paper-position details;
- entry fill methodology + market-data source reference;
- closed-trade exit methodology + source reference;
- closed-trade gross and net realized P&L using the centralized accounting domain;
- journal availability state;
- journal revision when persisted;
- chronological append-only journal entries.

## No fabricated open P&L

This read model intentionally performs no market-data read.

For an open position, `unrealizedPnl` is therefore `null`.

Fresh unrealized P&L belongs to the existing freshness-bound portfolio read model, where a provider quote is checked against the configured freshness policy before any mark is shown.

This prevents a trade-detail screen from quietly using stale or invented prices.

## Missing journal semantics

A missing journal aggregate is represented explicitly as:

- `status: "not_created"`;
- `revision: null`;
- empty entries.

This is different from a persisted journal at revision 1 with zero entries.

NIVEDGE therefore does not invent a stored journal merely because the lifecycle trade exists.

## Cross-repository consistency

When a journal exists, the read model revalidates it against the current paper request using `validatePaperTradeContextForRequest(...)`.

This fails closed if any of the following drift:

- owner ID;
- paper request ID;
- opportunity version ID;
- canonical setup snapshot.

Lifecycle and journal revisions remain independent by design. Journal note appends do not contend with request/position CAS revisions.

## Accounting

Closed-trade accounting reuses `calculateClosedPaperPositionAccounting(...)`.

The detail read model does not reimplement P&L math.

This preserves the existing rules for:

- gross realized P&L;
- gross realized return;
- entry simulated charges;
- exit simulated charges;
- total simulated charges;
- net realized P&L;
- net realized return.

## Side-effect boundary

The read model performs no:

- `compareAndSet`;
- database write;
- Supabase call;
- market quote read;
- provider HTTP;
- broker call;
- live trading;
- automatic paper fill;
- timestamp generation;
- randomness.

It is a read-only composition layer.

## Security and project isolation

Repository access remains exact-user scoped.

If a repository implementation returns an aggregate outside the requested owner/request scope, the read model throws instead of trusting it.

No PlaceAI resource is referenced.

Issue #16 remains authoritative: durable NIVEDGE persistence cannot be connected to the known PlaceAI-contaminated Supabase environment.

## Verification

The dedicated behavior suite covers:

- pending trade + canonical setup + no journal;
- explicit `not_created` journal state;
- open trade + persisted journal;
- no fabricated unrealized P&L;
- closed trade + centralized gross/net accounting;
- entry/exit market-data source provenance;
- lifecycle-not-found without journal probing;
- cross-user lifecycle repository leakage;
- cross-repository journal/request identity mismatch;
- invalid aggregate revision;
- absence of repository mutation, provider, database, broker, randomness or invented-time behavior.

The full NIVEDGE CI chain must also pass TypeScript, project-isolation checks, production build, runtime smoke and Cloudflare preview verification before merge.
