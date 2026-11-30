# Development Production-Runtime Performance Smoke — 2026-12-01

Status: development/CI regression control. This is **not** production capacity, geographic latency, licensed market-data, broker-transport or SLA acceptance.

## Purpose

NIVEDGE now has a bounded performance regression smoke for the built Next.js production runtime. The goal is to catch gross application regressions without pretending a shared CI runner represents real production traffic.

The check runs only after the normal production build and the existing runtime/maintenance smoke tests.

## Workload

The smoke starts the built application locally with `next start`, waits for the minimal health endpoint, and warms each measured route once so first-render/cache effects are excluded from the measured set.

Measured routes:

- `/healthz`
- `/`
- `/markets`
- `/options`
- `/research`
- `/trader`

The measured workload is four rounds across all six routes: **24 requests**, with a maximum concurrency of **4**.

Every measured request must:

- complete successfully with HTTP 200;
- return a non-empty body;
- complete within the broad per-request development ceiling;
- contribute to an overall p95 that remains below the broad development regression ceiling.

## Budgets

These limits are intentionally loose enough for GitHub CI variability while still detecting multi-second application regressions:

- per-request maximum: **8,000 ms**;
- overall p95 maximum: **4,000 ms**;
- request timeout: **10,000 ms**.

The script prints structured JSON with p50, p95, max and per-route p50/p95/max observations. CI success is evidence that this source revision stayed inside the development regression envelope on that runner only.

## Why this is not a load test

This check does not model:

- production Cloudflare geography or cache behavior;
- mobile/carrier networks;
- licensed market-data ingestion;
- broker API latency/rate limits;
- authenticated production persistence traffic;
- sustained concurrency, soak, burst or capacity limits;
- production SLO/SLA commitments.

Those require an explicitly approved production environment and the external/provider gates already tracked by NIVEDGE.

## Executable evidence

- `npm run build`
- `npm run smoke:foundation`
- `npm run smoke:maintenance`
- `npm run smoke:performance`

The performance smoke must remain after the normal runtime and maintenance checks so performance evidence never substitutes for correctness or fail-closed security controls.
