# Local Production Performance Budget v0.1

Date: 2026-12-02
Status: Reviewed CI regression boundary
Scope: Local Next.js production-runtime rendering and SSR response-size regression
Not in scope: Production SLA, internet latency, provider latency, browser Core Web Vitals, geographic latency, capacity testing

## Why this exists

NIVEDGE had a local-production smoke, but its acceptance thresholds were intentionally broad:
- overall p95: 4,000 ms;
- per-request maximum: 8,000 ms;
- six measured routes.

The most recent pre-change CI sample on 2026-12-02 observed:
- p50: 27.4 ms;
- p95: 54.7 ms;
- maximum: 55.1 ms;
- 24 measured requests;
- four concurrent requests.

That evidence shows the old seconds-level budget was too loose to detect a material rendering regression.

## v0.1 measured surfaces

The performance smoke warms and then measures:

- `/healthz`
- `/`
- `/markets`
- `/markets/overview`
- `/markets/equities`
- `/markets/crypto`
- `/markets/fx`
- `/watchlist`
- `/options`
- `/research`
- `/trader`
- `/brokers`

Each route receives four measured requests after warm-up. Work is issued with bounded concurrency.

## Budgets

The first tightened regression budget is deliberately above the observed baseline to absorb ordinary GitHub runner variance while still catching order-of-magnitude regressions.

- overall p95: 750 ms;
- per-route p95: 1,000 ms;
- individual request ceiling: 2,500 ms;
- SSR response body ceiling: 750,000 bytes;
- request timeout: 4,000 ms.

These are CI regression limits, not user-facing SLA promises.

## Deterministic external-data policy

Public market routes can depend on Kraken or ECB/Frankfurter transport.

A rendering budget must not fail because an external provider is slow or unavailable. The smoke server therefore sets the server-only flag:

`NIVEDGE_EXTERNAL_MARKET_DATA_DISABLED=true`

The reviewed public-market adapters consume the shared `isExternalMarketDataDisabled()` policy.

This produces unavailable/disabled market states while preserving the route-rendering work. It does not:
- enable a provider;
- bypass authentication;
- alter broker authorization;
- change production provider behavior;
- fabricate market data.

The existing product-browser rehearsal still uses its own reviewed `NEXT_PUBLIC_APP_ENV=nivedge-product-rehearsal` boundary.

## What the smoke measures

The smoke measures complete HTTP response time and response-body size from a local `next start` production build.

It is useful for catching:
- accidental blocking server work;
- severe route-rendering regressions;
- unexpectedly large SSR payloads;
- broken critical public routes;
- performance drift as new market workspaces are added.

## What it does not measure

This gate must never be described as:
- browser Core Web Vitals evidence;
- production capacity evidence;
- geographic latency evidence;
- public-provider latency evidence;
- broker latency evidence;
- a production SLA;
- mobile-device CPU evidence.

Those require separate browser and production observability.

The separate mobile Chromium smoke now adds deterministic local-production LCP and CLS regression
budgets under [Local Browser Web Vitals Regression v0.1](./65_LOCAL_BROWSER_WEB_VITALS_REGRESSION_V0_1.md).
Those browser metrics remain synthetic CI evidence and still do not establish production field CWV.

## Regression protection

Release acceptance requires:
- pure external-data policy behavior tests;
- source proof that Kraken spot, Kraken Futures and ECB reference adapters use the shared policy;
- source proof that all critical public routes remain in the smoke;
- source proof that performance budgets are not silently loosened;
- the real post-build local-production smoke;
- full CI and existing release gates.
