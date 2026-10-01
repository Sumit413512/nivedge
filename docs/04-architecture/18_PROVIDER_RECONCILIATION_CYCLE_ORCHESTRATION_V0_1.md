# Provider Reconciliation Cycle Orchestration v0.1

Date: 2026-10-01
Gate: 4 — Development Foundation

## Purpose

This layer composes the already-reviewed Nivedge reconciliation primitives into one pure server-oriented lifecycle without enabling broker HTTP execution.

A reconciliation cycle has two phases:

1. prepare a non-executable provider lookup plan from current durable execution state;
2. accept a provider reconciliation observation, re-derive the expected cycle from current durable state, normalize the observation, and apply only the domain-owned reconciliation outcome.

## Preparation sources

### Server requested

A server-requested cycle uses only the durable submission attempt and its deterministic Nivedge provider correlation identity.

- when a durable provider order ID exists, the reviewed provider lookup is direct;
- when provider order identity is absent, the existing provider-specific correlation fallback is used;
- no retry or resubmission permission is created.

### Provider callback

A callback-triggered cycle first passes through the callback reconciliation-binding policy.

- the callback is only a wake-up hint;
- callback status is retained only as non-authoritative context;
- a callback provider order ID can narrow the provider lookup only when it is already durable or is bound by the exact canonical Nivedge correlation reference;
- provider, provider-order and correlation mismatches defer fail-closed.

## Revalidation before applying an observation

A previously prepared cycle is not trusted as execution authority.

Before any provider observation can affect returned execution state, Nivedge re-derives the expected cycle from:

- the current execution intent;
- the current durable submission attempt;
- the current opaque credential-bundle binding reference;
- the original normalized callback trigger when the cycle was callback-driven.

The supplied cycle reference and reconciliation-plan reference must match the re-derived cycle.

This prevents stale or forged orchestration data from bypassing current durable identity.

## Observation boundary

The provider observation is passed through the existing provider reconciliation normalizer.

Only the normalized domain outcome can be applied.

Therefore:

- transport ambiguity remains `still_unknown`;
- malformed/non-2xx/unsupported provider responses remain fail-closed;
- provider/order/correlation drift becomes conflict evidence;
- coherent provider fill evidence can advance execution state;
- callback claims themselves never become fill/acknowledgement/cancel/reject truth.

## Time semantics

Provider callback/provider-local timestamps are not used to infer chronology.

The only reconciliation progression time is the explicit server-side `checkedAt` carried by the provider reconciliation observation. Existing domain rules require it to be monotonic relative to prior reconciliation evidence.

## Security and execution boundary

The reconciliation-cycle module:

- performs no HTTP;
- contains no provider credential material;
- accepts only an opaque credential-bundle reference;
- performs no database/Supabase mutation;
- does not create or submit orders;
- does not retry or resubmit orders automatically;
- cannot promote callback data directly to execution truth;
- preserves the existing `reconcile_before_resubmit` invariant.

Real provider transport, broker credentials, persistence and live-order activation remain outside this checkpoint and remain blocked by the existing legal/partner/environment controls.
