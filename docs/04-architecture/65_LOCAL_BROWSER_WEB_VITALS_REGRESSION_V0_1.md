# Local Browser Web Vitals Regression v0.1

Date: 2026-12-06
Status: Reviewed Stage 14 CI regression boundary
Scope: deterministic local Next.js production build in mobile Chromium
Not in scope: field/RUM Core Web Vitals, production geography, provider latency, capacity/SLA, or production INP evidence

## Goal

NIVEDGE already had a cold mobile browser performance smoke for transfer size, FCP and command-surface readiness. Stage 14 also calls for a Web Vitals budget.

This slice adds deterministic **Largest Contentful Paint (LCP)** and **Cumulative Layout Shift (CLS)** regression checks to that existing production-build browser smoke.

## Budgets

For every measured route in the existing mobile Chromium smoke:

- LCP <= 2,500 ms;
- CLS <= 0.1;
- FCP <= 1,000 ms;
- document transfer <= 20,000 bytes;
- first-load JavaScript transfer <= 185,000 bytes;
- stylesheet transfer <= 40,000 bytes;
- command surface ready <= 1,800 ms.

The LCP and CLS thresholds match NIVEDGE's documented public-web engineering targets. They are CI regression budgets, not public claims.

The first-load JavaScript ceiling was first tightened from 225,000 to 190,000 bytes after the global Find
dialog/search payload was moved behind an on-demand client boundary. A later measured Trader slice then
moved the two manual paper planners behind conditional dynamic imports. Cold `/trader` script transfer
fell from about 176.9 KB to **172,449 bytes** on the exact PR head, so the ceiling is now **185,000 bytes**.
That preserves about 12.5 KB of measured regression margin while permanently retaining the bundle saving.
Find readiness remains budgeted separately at 1,800 ms.

## Measurement model

The smoke:

1. starts the exact local production build with external public market-data transport disabled;
2. creates a fresh mobile Chromium context per route with HTTP cache disabled;
3. installs buffered PerformanceObserver collectors before navigation;
4. records LCP and layout-shift entries from initial page load;
5. excludes layout shifts that have recent user input;
6. waits for fonts plus two animation frames before reading the initial metrics;
7. validates the existing Find command interaction and mobile Trader action behavior;
8. fails when any route exceeds a budget.

The measurement remains cold-route and deterministic. Third-party chart/provider loading is not part of this test.

## CLS zero handling

A CLS value of exactly 0 is valid and desirable. The smoke therefore requires CLS to be finite and non-negative rather than strictly greater than zero.

LCP must be observed and greater than zero; Chromium support for both required observer entry types is itself an acceptance requirement for this CI test.

## INP boundary

This test does **not** claim INP.

The existing command-surface readiness check remains a deterministic interaction/readiness regression signal, but true production INP requires field or appropriately instrumented production evidence.

NIVEDGE's public performance requirements continue to target good p75 production CWV where measurable:
- LCP <= 2.5 s;
- INP <= 200 ms;
- CLS <= 0.1.

## Production evidence boundary

Passing this test does not establish:
- production p75 Core Web Vitals;
- mobile-device population performance;
- real network/geographic performance;
- third-party market-data/chart latency;
- production provider or broker latency;
- capacity or SLA acceptance.

Production field metrics remain a separate launch/operations requirement after consent/legal analytics and production observability are approved.

## Regression protection

CI source checks must retain:
- the LCP and CLS budgets;
- pre-navigation PerformanceObserver installation;
- CLS recent-input exclusion;
- the v2 browser-performance evidence kind;
- the explicit non-production-CWV boundary;
- the existing route, transfer, mobile Trader and interaction checks.
