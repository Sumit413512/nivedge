# Public Marketplace Request Cache v0.1

Date: 2026-12-06
Status: Stage 14 internal performance hardening
Scope: public Experts, Trade Ideas and Research server read models
Not in scope: customer Auth/session state, broker/account data, live market prices, provider transport, persistent CDN/data caching

## Problem

Public expert and opportunity detail routes can request the same approved public record more than once during one server-render path. A common case is a dynamic route where `generateMetadata` resolves the record and the page body resolves the same slug/version again.

That duplicated work is harmless with today's empty-by-default in-memory repositories, but it becomes unnecessary database/read-model work when approved persistence adapters eventually replace them.

## Boundary

The cache uses React's server `cache()` API and the module is marked `server-only`.

Properties:
- memoization is request-scoped rather than a persistent cross-request data cache;
- exact function arguments form the lookup identity;
- list reads and detail reads remain read-only;
- metadata and page rendering can share the same expert slug or opportunity version result;
- underlying public repositories remain responsible for eligibility and fail-closed filtering.

Explicitly forbidden in this cache:
- cookies, headers, sessions or user identity;
- customer Auth state;
- broker credentials, portfolios or account-private market data;
- live market prices/streams;
- `unstable_cache` or other persistent stale-data policy.

## Surfaces

The request-cached public functions are consumed by:
- `/experts`;
- `/experts/[slug]`;
- `/opportunities`;
- `/opportunities/[versionId]`;
- `/opportunities/[versionId]/stress`;
- `/research`.

## Verification

CI requires:
- the cache module to remain `server-only`;
- React request caching rather than persistent Next.js caching;
- all public marketplace routes to consume the cached composition rather than rebuilding it directly;
- metadata + page detail lookup parity for expert slugs and opportunity version IDs;
- the existing empty-by-default/fail-closed marketplace foundation;
- full typecheck/build, CI/customer Auth, Cloudflare Preview and isolated browser rehearsal.

This is an internal efficiency boundary. It is not production persistence, a CDN cache policy, provider activation or production capacity evidence.
