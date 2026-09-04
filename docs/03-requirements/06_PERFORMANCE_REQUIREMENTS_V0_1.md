# Performance Requirements v0.1

These are engineering targets, not public performance claims.

## Public-web targets
Aim for Core Web Vitals 'good' thresholds at the 75th percentile on production traffic where measurable:
- LCP <= 2.5 s;
- INP <= 200 ms;
- CLS <= 0.1.
Do not delay launch solely on synthetic scores if real bottlenecks are understood and a risk decision is documented; do not call performance complete without production evidence.

## Application interaction budgets
- navigation should provide immediate visual response;
- search/filter actions should return or show an explicit loading state promptly;
- long-running broker imports/stress calculations must be asynchronous or report progress rather than block an HTTP request indefinitely;
- execution confirmation must prioritize correctness and authoritative broker state over animation speed.

## Data/query controls
- no unbounded marketplace/history queries;
- paginate/time-bound orders/fills/audit views;
- index ownership/foreign-key/time/filter columns used by RLS and common queries after query-plan review;
- avoid N+1 broker/API calls;
- cache only data whose privacy/staleness semantics allow it.

## Bundle/render controls
- Server Components by default;
- minimize client JavaScript;
- lazy-load non-critical analytics/visualization code;
- optimize images/fonts only after final brand assets are supplied;
- avoid heavy decorative libraries that do not support product information hierarchy.

## External providers
Broker/API latency has separate telemetry from Nivedge server latency. Timeouts, rate limits and circuit-breaking policy are provider-specific. A provider slowdown must not freeze unrelated product surfaces.

## Performance test gates
- CI build/runtime smoke;
- route-level bundle/render inspection;
- representative seeded dataset query profiling;
- broker sandbox latency/retry tests;
- production mobile/desktop Lighthouse or equivalent diagnostics;
- real-user metrics after consent/legal analytics setup.