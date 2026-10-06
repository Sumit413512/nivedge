# Paper Trade Routes v0.1

Date: 2026-10-06  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Routes mounted with fail-closed persistence gate; durable NIVEDGE persistence remains disabled.

## Purpose

This slice mounts the first real user-facing Paper Trades routes on top of the existing owner-scoped read loader and presentation layers:

- `/paper-trades`
- `/paper-trades/[requestId]`

The routes are intentionally useful without pretending that durable storage is ready.

Mounting the route does **not** mean durable Paper Trades storage has been enabled. Route availability and persistence availability remain separate states.

## Current production behavior

NIVEDGE does not yet have a verified dedicated persistence environment for durable paper-trade data.

The production route runtime therefore exposes:

```text
persistence_unavailable / environment_unverified
```

The list and detail routes render an honest unavailable state and do not synthesize an empty portfolio, sample positions or made-up P&L.

## Persistence-first route gate

The route controller checks persistence availability before authentication.

Current flow:

```text
route request
  -> persistence source check
  -> persistence unavailable
  -> render safe unavailable state
```

No authentication or clock access is performed in this state.

Future verified flow:

```text
route request
  -> verified NIVEDGE persistence source ready
  -> require cryptographically verified server-side identity
  -> owner-scoped read loader
  -> existing portfolio/detail read model
  -> existing presentation component
```

This prevents the route from inventing a user ID or choosing ownership from URL/query input.

## Authentication boundary

When persistence is eventually ready, the route runtime uses the existing `requireVerifiedIdentity()` boundary.

The route controller itself remains auth-neutral and does not import:

- Supabase clients;
- cookies;
- headers;
- session helpers.

A verified user ID must be injected before any owner-scoped portfolio/detail read.

Unknown or cross-user detail request IDs remain `not_found` through the existing repository/read-loader contract.

## Current environment safety

The production route runtime is hard-gated as `environment_unverified`.

It does not instantiate:

- `InMemoryPaperTradingRepository` in production;
- `InMemoryPaperJournalRepository` in production;
- a concrete Supabase persistence adapter;
- the known PlaceAI-contaminated project reference.

Issue #16 remains authoritative. No NIVEDGE durable paper persistence is enabled until a dedicated NIVEDGE-only environment is verified.

## User experience

The new route state uses simple trader language:

- Paper Trades
- Paper Trading
- Back to Trade
- Open Option Chain

It retains the exact safety boundary:

`PAPER / SIMULATED — NO BROKER EXECUTION`

The unavailable state explains that storage is not active yet and explicitly states that NIVEDGE does not create sample positions or made-up P&L.

## Navigation

`Paper Trades` is now a primary navigation destination.

When real owner-scoped rows are available, each list row includes a `View details` link to `/paper-trades/[requestId]`.

## Loading and error states

The route includes dedicated loading and error UI.

Unexpected errors state that:

- no paper trade was changed;
- no simulated position was changed;
- no broker order was changed.

Loading/error UI never implies live execution.

## Regression protection

`test-paper-trade-routes.mjs` verifies:

- persistence-unavailable route returns before auth and clock access;
- blocked detail route also avoids auth/time access;
- ready route requires verified identity exactly once;
- detail route requires verified identity but no portfolio clock;
- empty ready repository stays genuinely empty;
- detail misses remain owner-scoped `not_found`;
- route controller has no Supabase/cookie/auth coupling;
- current runtime remains `environment_unverified`;
- production runtime does not mount fake repositories or contaminated Supabase references;
- routes do not select ownership from hard-coded/query user IDs;
- exact paper-only safety copy remains visible;
- navigation and future detail links are present.

The India-language regression set also includes the new Paper Trades routes and components.

## Non-goals

This slice does not enable:

- durable paper-trade writes;
- Supabase persistence;
- user migration;
- market-data vendor HTTP;
- automatic paper entry/exit execution;
- broker credentials;
- live trading;
- PlaceAI resources.

## Next dependency

The next persistence milestone remains external to this route:

1. provision/verify a dedicated NIVEDGE persistence environment;
2. implement the concrete repository adapters against that environment;
3. verify migrations/RLS/access control;
4. enable the route runtime `ready` source only after those checks pass.

Until then, the mounted routes fail closed by design.
