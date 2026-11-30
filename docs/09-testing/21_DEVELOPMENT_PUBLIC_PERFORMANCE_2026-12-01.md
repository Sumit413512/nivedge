# Development Public Performance Regression — 2026-12-01

Status: development-only regression evidence. This is not a production SLA, capacity certification or provider/network benchmark.

## Purpose

NIVEDGE Gate 4/6 work requires performance evidence that can be reproduced without licensed market data, production infrastructure or external broker dependencies. This check guards the public application shell against obvious local production-build regressions while preserving fail-closed unavailable states.

## Executable check

After `npm run build`, CI runs:

```
npm run smoke:public-performance
```

The smoke starts the built Next.js application with `next start` on loopback and exercises:

- `/`
- `/markets`
- `/options`
- `/research`
- `/trader`
- `/paper-trades`

Each route is warmed once before measurements.

## Current regression budgets

- hard per-request timeout: 4,000 ms;
- warmed local p95 budget per route: 1,500 ms across five samples;
- maximum HTML response body: 1,000,000 bytes per sampled route;
- concurrent burst: 18 requests distributed across the six routes;
- burst wall-clock budget: 5,000 ms.

The script prints the measured p95 and maximum HTML bytes per route plus burst elapsed time into CI logs.

## Why these numbers are deliberately broad

GitHub-hosted runners vary in CPU scheduling and filesystem/cache performance. The budgets are chosen to catch major regressions, hangs and accidental response growth without pretending CI loopback timings equal user-visible production latency.

A future approved production environment should define separate:

- geographic latency/SLO targets;
- cold-start measurements;
- authenticated/API latency budgets;
- licensed market-data/provider latency;
- broker execution/reconciliation latency;
- sustained concurrency/load and soak testing;
- real-user monitoring and availability objectives.

## Truth boundaries

Passing this check does not mean:

- NIVEDGE is production-ready;
- Cloudflare or Supabase have a production SLA accepted for NIVEDGE;
- market-data or broker latency is measured;
- provider capacity or exchange load is certified;
- legal/provider/production gates #6, #7, #8 or #16 are resolved.

It is repeatable source-controlled development performance evidence only.
