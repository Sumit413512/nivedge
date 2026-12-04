# NIVEDGE Background Alert Evaluation Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract is the first server-side/background-ready alert evaluation layer for Stage 8. It converts reviewed account-owned price-alert definitions plus timestamped market observations into bounded trigger episodes, deterministic delivery intents and privacy-bounded audit envelopes.

It is intentionally **not** a scheduler, poller, queue, notification transport or market-data integration.

## Inputs

Each evaluation cycle receives:

- an opaque account-scope reference;
- a unique cycle reference and evaluation timestamp;
- account notification intent;
- up to the durable 100 price-alert definitions;
- a bounded set of normalized market observations;
- prior trigger-episode state;
- an explicit evaluation policy.

Market observations bind:

- exact supported instrument identity;
- current price or explicit unavailability;
- observation timestamp;
- opaque source reference.

Raw provider bodies, credentials, headers and cookies are not accepted by this contract.

## Freshness and chronology

A policy defines:

- maximum alerts evaluated per cycle;
- maximum observations accepted per cycle;
- maximum delivery intents planned per cycle;
- maximum observation age;
- permitted future-clock skew.

Missing, unavailable, stale or excessively future-dated observations never trigger delivery. Existing trigger episodes are preserved through temporary data unavailability so outages do not manufacture duplicate trigger episodes.

Evaluation time may not move backwards relative to an existing episode.

## Trigger episode semantics

A trigger episode starts when an enabled alert condition is first observed as met.

The episode identity binds:

- account scope;
- exact immutable alert-definition fingerprint;
- first triggering observation timestamp.

While the condition remains met, repeated cycles retain the same episode and do not create a second delivery intent after one has been planned.

When the condition returns to waiting, or the alert is disabled/removed, the episode is re-armed/cleared. A later trigger therefore receives a new episode identity.

Any unexpected alert-definition drift under the same alert ID fails closed.

## Notification intent and rate deferral

The account preference remains user-editable metadata and is not authorization.

When notification intent is off:

- the trigger episode can still be recorded;
- no delivery intent is planned;
- the episode is retained as `deferred_intent`.

If intent later becomes enabled while the same trigger episode is still active, that same episode may produce one deterministic delivery intent.

Per-cycle delivery capacity is bounded. Excess trigger episodes remain `deferred_rate` and may be considered again in a later cycle without losing episode identity.

## Audit boundary

Each decision emits a deterministic metadata-only audit envelope for states such as:

- evaluation capacity deferred;
- disabled;
- unavailable/stale/future data;
- waiting;
- re-armed;
- trigger started;
- sustained-trigger deduplicated;
- notification-intent deferred;
- rate deferred;
- delivery intent planned.

Audit envelopes explicitly state:

- `transportExecuted: false`;
- `orderExecutionAllowed: false`.

They do not carry provider bodies, Authorization values, cookies, API keys or broker credentials.

## Explicit non-goals

This contract performs no:

- timer or cron scheduling;
- provider polling or WebSocket subscription;
- database write;
- queue publication;
- browser/service-worker notification;
- email, SMS or push-vendor delivery;
- broker API call;
- order placement;
- automatic execution.

A future persistence/scheduler/transport layer must preserve the deterministic episode and delivery-intent references and add its own separately reviewed idempotency, durable audit, retry and permission controls.

## Verification

`scripts/test-background-alert-evaluation.mjs` covers:

- waiting and first trigger;
- sustained-trigger deduplication;
- stale/future-data rejection;
- re-arm and retrigger;
- notification-intent deferral and later enablement;
- per-cycle delivery rate deferral;
- bounded alert evaluation capacity;
- account-scope isolation;
- alert-definition drift rejection;
- secret-free/side-effect-free audit and source boundaries.

The regression is part of `npm run verify` and the explicit CI test list.
