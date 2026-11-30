# Development Browser Runtime Diagnostics Smoke — 2026-12-01

Status: implemented on the feature branch; acceptance requires the isolated product/browser rehearsal to pass on the exact commit.

## Purpose

The NIVEDGE release checklist requires console, network and runtime-error inspection when browser tooling is available. The existing product rehearsal already verifies functional journeys, responsive behavior and accessibility, but it did not independently fail the run when a core route emitted a browser console error, uncaught client exception, same-origin request failure or same-origin 5xx response.

This smoke adds that development regression boundary without replacing existing user-flow acceptance.

## Routes

The smoke opens these core routes one at a time against the loopback Next.js application:

- `/`
- `/markets`
- `/options`
- `/research`
- `/trader`
- `/paper-trades`
- `/security`

Each route must return HTTP 200 and expose its `main` element.

## Browser diagnostics

For each isolated route page, the smoke fails on:

- browser console events whose type is `error`;
- uncaught `pageerror` exceptions;
- failed same-origin requests;
- same-origin HTTP responses with status 500 or higher.

Expected product states such as unavailable feeds, signed-out/private states and ordinary 4xx authorization/not-found responses are not automatically classified as runtime failures by this smoke.

## Failure evidence and redaction

Diagnostic failure output is deliberately metadata-only. It may contain:

- the tested route;
- same-origin path only, without query/hash;
- request method/resource type;
- HTTP status;
- exception name;
- console source path and line/column.

The smoke must not capture or print:

- console message text;
- response bodies;
- JSON payloads;
- request headers;
- Authorization values;
- cookies;
- request post data;
- URL query strings/fragments.

This keeps browser diagnostics useful without turning CI logs into a sensitive-data sink.

## Ordering

The runtime diagnostics smoke runs after:

1. the full authenticated/public product/browser journey;
2. the accessibility/reflow smoke.

It therefore supplements those acceptance layers and cannot replace them.

## What this proves

A passing exact-head product rehearsal provides development evidence that the tested core routes complete without detected browser console errors, uncaught page exceptions, same-origin network failures or same-origin 5xx responses under the isolated loopback environment.

## What this does not prove

This is not:

- production-domain runtime acceptance;
- external broker/market-data/provider health verification;
- production telemetry or alert-delivery acceptance;
- offline/network-loss UX certification;
- exhaustive testing of every authenticated route or browser engine;
- a guarantee that every 4xx response is correct.

Production runtime/logging acceptance still requires the explicitly designated production environment, approved provider credentials/data rights where applicable, and production monitoring/on-call ownership.
