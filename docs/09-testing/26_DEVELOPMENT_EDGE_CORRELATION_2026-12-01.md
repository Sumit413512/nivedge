# Development Edge Correlation Acceptance — 2026-12-01

Status: implemented on the feature branch; acceptance requires CI plus immutable Cloudflare Preview verification on the exact commit.

## Purpose

NIVEDGE's observability architecture requires a safe correlation/request reference without exposing credentials or request content. This batch adds executable development evidence at the Cloudflare request boundary while preserving the existing maintenance, abuse-budget, OpenNext routing and response-security order.

## Development edge behavior

For each Cloudflare Worker request:

1. The Worker creates a fresh UUIDv4-style `X-NIVEDGE-Correlation-ID`.
2. Any client-supplied value using that header is overwritten.
3. The correlated request is passed through maintenance control, edge request budgeting and OpenNext.
4. The same server-generated ID is returned on the secured response.
5. Maintenance and rate-limit/service-unavailable responses use the same request correlation identity because correlation is established before those gates.

The correlation value is a non-secret reference. It contains no user identity, credential, request body or provider payload.

## Source regression checks

`scripts/test-worker-correlation.mjs` verifies:

- UUID shape validation;
- caller-controlled correlation values are overwritten;
- a new request receives a different server-owned ID;
- downstream authorization/cookie headers and request bodies are preserved for normal handling but are not inspected or logged by the correlation module;
- the response returns the exact request correlation ID;
- malformed injected correlation IDs fail closed in source-level helpers.

`scripts/test-worker-response-security.mjs` verifies secured responses carry valid unique correlation IDs while retaining the existing cache, CSP, referrer and privacy policies.

## Deployment probes

The immutable Cloudflare Preview security probe and stable Development probe now require:

- a valid `X-NIVEDGE-Correlation-ID` on every tested response;
- a unique value for each tested request.

The probes include public, private, health and denial paths. Therefore deployment success alone is insufficient: a Worker that loses the correlation header or reuses one ID across requests fails verification.

## Sensitive-data boundary

The correlation module must not:

- read request bodies;
- read or log Authorization headers;
- read or log cookies;
- include actor/account/broker/provider data in the ID;
- emit credentials or request content to console output.

This batch does not introduce a logging sink or telemetry vendor.

## What this proves

A passing exact-head CI + Cloudflare Preview run provides development evidence that the deployed Worker establishes a fresh server-owned request reference before internal routing and returns it consistently without trusting client-selected correlation values.

## What this does not prove

This is not:

- production telemetry/monitoring acceptance;
- a production log-retention policy;
- alert delivery/on-call acceptance;
- a distributed trace across external providers;
- a production SLO/SLA;
- authorization, idempotency or execution-intent identity.

High-risk broker execution continues to use its separate execution-intent/provider-attempt correlation boundaries. Production observability acceptance remains dependent on the explicitly approved production environment and monitoring design.
