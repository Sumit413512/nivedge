# Public Build Asset Budget v0.1

Date: 2026-12-02
Status: Reviewed CI regression boundary
Scope: NIVEDGE-owned files emitted under `.next/static`

## Baseline

The first measurement was taken from PR #357 after a successful Next.js production build on GitHub Actions.

Observed build:
- files: 59
- total static raw bytes: 1,740,223
- JavaScript files: 41
- JavaScript raw bytes: 1,458,632
- JavaScript gzip bytes: 415,622
- largest JavaScript raw bytes: 233,343
- largest JavaScript gzip bytes: 72,881
- CSS files: 18
- CSS raw bytes: 281,591
- CSS gzip bytes: 59,336
- largest CSS raw bytes: 117,973
- largest CSS gzip bytes: 20,550

The baseline was measured before setting the final thresholds. The opening PR used deliberately broad discovery ceilings only to collect this evidence.

## Final v0.1 budgets

The final limits preserve useful engineering headroom while remaining close enough to catch material payload growth:

- total JavaScript gzip: **550,000 bytes**
- largest JavaScript gzip chunk: **100,000 bytes**
- total CSS gzip: **80,000 bytes**
- largest CSS gzip file: **30,000 bytes**
- total raw `.next/static`: **2,250,000 bytes**

Approximate baseline headroom:
- total JS gzip: 32%
- largest JS gzip: 37%
- total CSS gzip: 35%
- largest CSS gzip: 46%
- total static raw: 29%

Budget changes require an explicit regression-test update; they cannot be loosened silently.

## Measurement method

After `npm run build`, CI recursively scans `.next/static`.

For JavaScript and CSS it records:
- file count;
- total raw bytes;
- total gzip bytes using Node's gzip implementation;
- largest file raw and gzip size;
- largest file relative path.

It also records the raw byte total for every file under `.next/static`.

The checker fails closed on:
- missing roots;
- symbolic links;
- unexpected non-file/non-directory entries;
- any budget breach.

The separate public-build-artifact policy continues to reject public source maps.

## Why union-of-build-assets

This first budget intentionally measures the full NIVEDGE-owned static build union rather than pretending it is a route transfer budget.

It catches:
- accidental dependency growth;
- large shared chunks;
- CSS accumulation;
- static-output growth across new workspaces.

## Explicit non-claims

This metric is not:
- route-specific transferred JavaScript;
- browser cache behavior;
- hydration cost;
- third-party TradingView weight;
- Core Web Vitals;
- device CPU performance;
- production network latency.

Those need separate evidence.

## Release-gate integration

CI requires:
1. fixture tests for measurement and failure behavior;
2. production budget constants locked by test;
3. full TypeScript/build;
4. public-build artifact policy;
5. real `.next/static` budget check;
6. local production runtime performance smoke;
7. Cloudflare Preview;
8. isolated product browser rehearsal.

The browser rehearsal workflow now watches both `package.json` and `package-lock.json`, so package-script/runtime changes cannot bypass the product-browser release gate.
