# Paper Trade Read Loader v0.1

Date: 2026-10-05  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Route-facing read boundary; deliberately not connected to a production persistence adapter.

## Purpose

This slice adds the server/application boundary that future Paper Trades list and detail routes can call without coupling those routes to a specific database, Supabase project, authentication implementation or market-data vendor.

The loader composes existing controlled read models. It does not create another paper-trading domain model.

## Inputs are explicit

The caller must provide:

- an already verified `userId`;
- a `PaperTradeReadSource`;
- an explicit evaluation timestamp for portfolio reads.

The loader deliberately does not:

- read cookies or headers;
- call Supabase Auth;
- infer the current user;
- call `Date.now()`;
- select an environment automatically.

A future authenticated Next.js route may obtain a verified identity in its own server boundary and then pass only the verified user ID into this loader.

## Persistence source states

`PaperTradeReadSource` has two top-level states.

### persistence_unavailable

Reasons currently include:

- `not_configured`;
- `environment_unverified`.

This state is returned to the caller as-is.

The loader does **not** convert unavailable persistence into an empty portfolio. That distinction is important: “no trades exist” and “NIVEDGE cannot safely read the trade store” are different product states.

Issue #16 remains authoritative. The currently contaminated / PlaceAI-associated Supabase environment must not be used as a NIVEDGE paper-trading source.

### ready

A ready source contains the already-authorized abstractions required by the read models:

- `PaperTradingRepository`;
- `PaperJournalRepository`;
- market-data availability;
- portfolio freshness/mark policy.

The loader does not construct those adapters itself.

## Market-data states

Market data is explicit and independent from persistence.

### available

The injected `MarketQuoteProvider` flows through the existing freshness-bound portfolio read model.

The loader does not add an extra quote read.

### unavailable

The loader supplies a null quote provider to the existing portfolio read model.

This preserves real owner-scoped portfolio rows while causing open marks to remain `market_data_unavailable`.

Therefore:

- closed history can still load;
- Draft / Waiting / Cancelled / Expired rows can still load;
- open trades can still be identified;
- current open P&L is not fabricated;
- portfolio current total P&L stays unavailable when required.

## Portfolio loader

`loadPaperTradePortfolio(source, scope, evaluatedAt)`:

1. validates the injected user ID;
2. returns the persistence gate when storage is unavailable;
3. chooses the injected provider or explicit unavailable provider;
4. calls `readPaperPortfolioFromMarketProvider`;
5. returns the portfolio plus `marketDataStatus`.

The evaluation time is supplied by the caller to keep time deterministic and testable.

## Detail loader

`loadPaperTradeDetail(source, scope, requestId)`:

1. validates user ID and request ID;
2. returns the persistence gate when storage is unavailable;
3. composes the existing Paper Trade detail read model;
4. keeps unknown/cross-user request IDs as `not_found`;
5. performs no market-data read.

The detail read model therefore continues to avoid pretending that a live/current mark exists.

## Security / authorization boundary

Owner scoping remains mandatory in both repositories.

The loader accepts only a caller-supplied verified identity scope; it does not trust a user ID from a browser form or query string by itself.

A future route must resolve server-side authentication first, then pass the verified subject ID into this module.

## Side-effect boundary

This loader performs no:

- Supabase client creation;
- database schema selection;
- authentication lookup;
- cookie/header parsing;
- broker call;
- live order submission;
- persistence mutation;
- paper fill generation;
- automatic open/close;
- fake portfolio generation.

## Mounting gate

This slice still does not mount `/paper-trades`.

Production route mounting remains blocked until:

1. a dedicated NIVEDGE-only persistence environment is verified;
2. durable repository adapters preserve owner scope, CAS and replay semantics;
3. server-side authentication for the route is verified against the correct NIVEDGE environment;
4. persistence-unavailable / market-data-unavailable / not-found route states are presented clearly;
5. browser authorization tests prove one user cannot read another user’s paper trades.

## Verification

The regression suite verifies:

- persistence unavailable is distinct from an empty portfolio;
- market-data unavailable still loads real paper rows but not current P&L;
- one fresh open trade causes exactly one provider read;
- detail loading performs no market-data read;
- owner-scoped detail works;
- cross-user detail is masked as `not_found`;
- blank user/request IDs fail closed;
- no Supabase/auth/cookie/header/wall-clock/network/broker activation exists inside the loader.

The full NIVEDGE CI chain must still pass before merge.
