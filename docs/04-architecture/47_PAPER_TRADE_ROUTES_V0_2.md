# Paper Trade Routes v0.2

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Routes mounted with a fail-closed persistence gate; durable NIVEDGE persistence remains disabled.

## Purpose

This slice mounts the first real user-facing Paper Trades routes on top of the already verified read-loader, presentation and owner-scope boundaries:

- `/paper-trades`
- `/paper-trades/[requestId]`

Route availability and persistence availability are intentionally separate. Mounting these pages does **not** enable durable paper-trade storage.

## Current production behavior

NIVEDGE still does not have a verified dedicated persistence/Auth environment for durable paper-trade data.

The production route runtime is therefore frozen as:

```text
persistence_unavailable / environment_unverified
```

Both list and detail pages render an honest unavailable state. They do not create sample trades, fake positions, made-up P&L or a fake user identity.

## Persistence-first gate

Current request flow:

```text
route request
  -> inspect Paper Trade persistence source
  -> environment_unverified
  -> return unavailable state
```

In this state:

- authentication is not invoked;
- Supabase Auth is not dynamically loaded;
- the portfolio clock is not read;
- repositories are not instantiated;
- no market-data call occurs.

Future verified flow:

```text
route request
  -> verified NIVEDGE persistence source ready
  -> load cryptographically verified server identity
  -> createPaperTradeReadScopeFromVerifiedIdentity(identity)
  -> owner-scoped Paper Trade read loader
  -> shared Paper Trade route-state presentation
```

## Single owner-scope boundary

The route controller deliberately does not define another `{ userId }` identity model.

It consumes the verified `VerifiedIdentity` contract and converts it only through:

`createPaperTradeReadScopeFromVerifiedIdentity(...)`

That adapter retains only the verified subject ID and drops email, app metadata, authentication methods and assurance-level fields.

Route ownership never comes from:

- URL query values;
- form values;
- route parameters;
- hard-coded user IDs;
- client state.

The detail route parameter is only the paper request ID. Repository/read-loader owner masking remains authoritative for unknown and cross-user IDs.

## Auth activation boundary

`route-runtime.ts` uses a dynamic import for `getVerifiedIdentity()`.

The route controller checks persistence before calling that function. Therefore the current `environment_unverified` runtime does not activate the Supabase Auth path merely to render the unavailable page.

When persistence eventually becomes ready:

- missing verified identity returns a typed `authentication_required` route result;
- the list route reads the portfolio clock only after verified identity exists;
- the detail route requires verified identity but does not read the portfolio mark clock.

## User experience

The mounted route uses the existing India-first Paper Trade presentation:

- Paper Trades
- Paper Trading
- Open Trades
- Waiting
- Trade History
- Current/Closed Net P&L
- Charges to date
- View details

It retains the exact safety label:

`PAPER / SIMULATED — NO BROKER EXECUTION`

Primary navigation now includes `Paper Trades`.

Real portfolio rows link to `/paper-trades/[requestId]` using the owner-scoped request ID already present in the read model.

## Loading and error behavior

The route has dedicated loading and error states.

Loading never claims an order or fill.

Unexpected route errors explicitly state that no paper trade, simulated position or broker order was changed.

## Regression protection

`test-paper-trade-routes.mjs` verifies:

- persistence-unavailable list/detail return before Auth and clock access;
- ready list route verifies identity exactly once and reads the clock once;
- ready detail verifies identity without reading the portfolio clock;
- null verified identity produces `authentication_required`;
- unknown detail remains non-leaky `not_found`;
- route controller uses the single verified read-scope adapter;
- production runtime lazily loads Auth and remains `environment_unverified`;
- no in-memory repository or privileged Supabase credential is mounted in the production runtime;
- routes do not select ownership from URL/query/user-controlled input;
- route pages reuse shared presentation states;
- primary navigation exposes Paper Trades.

The India-language regression suite now also audits the mounted routes/components and the exact paper-only safety boundary. Its whitespace normalization bug is corrected to use actual whitespace matching (`/\s+/g`).

## Safety boundaries

This slice does not enable:

- durable paper-trade writes;
- Supabase persistence;
- a concrete database adapter;
- migrations;
- RLS activation;
- market-data vendor HTTP;
- automatic paper entry/exit execution;
- broker credentials;
- live trading;
- automatic order resubmission;
- PlaceAI resources.

## Remaining blocker

Issue #16 remains authoritative.

Before the runtime source can change from `environment_unverified` to `ready`:

1. provision or identify a dedicated NIVEDGE-only persistence/Auth environment;
2. verify its project identity is isolated from PlaceAI;
3. rehearse NIVEDGE migrations/RLS in a non-production environment;
4. implement durable owner-scoped Paper Trading and journal repositories;
5. verify server authentication against that environment;
6. run authorization/browser tests for cross-user access;
7. only then enable the ready source.
