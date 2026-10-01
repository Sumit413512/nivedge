# Provider Callback Reconciliation Orchestration v0.1

Date: 2026-10-01
Gate: 4 — Development Foundation

## Purpose

Provider callbacks are wake-up hints only. They are not execution truth and they never authorize order resubmission.

This layer connects a normalized callback trigger to an already-resolved durable Nivedge submission binding and produces a reviewed, non-executable provider reconciliation transport plan.

## Binding rules

A callback may produce a reconciliation plan only when all relevant identity checks pass:

- provider code must match the durable submission;
- if Nivedge already has a durable provider order ID, the callback order ID must match it exactly;
- if the durable provider order ID is missing, the callback order ID may be used only as a candidate when the callback also carries the exact canonical Nivedge provider-correlation reference;
- a different canonical Nivedge correlation reference fails closed;
- a callback with no durable order ID and no exact canonical Nivedge correlation cannot be used to guess a provider order.

## Authority boundary

The resulting provider order ID from a correlation-bound callback remains a reconciliation candidate, not execution evidence.

The orchestration layer:

- performs no HTTP request;
- reads no provider secret;
- performs no database mutation;
- does not interpret callback status as broker truth;
- does not infer chronology from provider callback timestamps;
- does not authorize automatic retry or resubmission;
- requires authoritative provider reconciliation before execution state may advance.

## Fail-closed dispositions

Callback/local-binding disagreement returns a deterministic defer disposition:

- `provider_mismatch`;
- `provider_order_id_mismatch`;
- `provider_correlation_mismatch`;
- `insufficient_callback_binding`.

These dispositions are intentionally non-authoritative. They indicate that Nivedge must not build a provider reconciliation lookup from that callback/local-binding pair.

## Security invariant

Durable Nivedge identity always wins over callback claims. A callback can narrow a reconciliation lookup only when it proves the exact correlation already derived from the durable submission identity.
