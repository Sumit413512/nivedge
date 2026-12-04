# NIVEDGE Background Alert Transport Lifecycle Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract defines the state machine after a background alert delivery intent has already been evaluated and persisted.

Transport now consumes a common alert-delivery envelope rather than price-specific fields. The envelope carries only account scope, delivery-intent reference, trigger-episode reference, alert identifier, observation/evaluation timestamps and an opaque source reference. Price target/current-price semantics remain owned and validated by the price-alert evaluator/persistence boundary. Future setup, expiry, paper and broker-attention alert families can therefore reuse this same transport lifecycle without creating a second delivery stack.

It deliberately separates:

- a persisted delivery intent;
- a channel-specific permission/permit reference;
- a transport attempt plan;
- an externally observed transport result;
- provider acknowledgement;
- end-user delivery confirmation.

A provider acknowledgement means only that a future transport provider accepted the notification request. It is **not** proof that a person received, saw, opened or acted on the notification.

## Channel permit boundary

Every transport attempt requires a bounded channel permit that binds:

- the exact account scope;
- the exact delivery-intent reference;
- one reviewed channel;
- a permit reference;
- an issue timestamp;
- an expiry timestamp.

The contract accepts only the channel identifiers:

- `web_push`;
- `email`;
- `sms`.

Listing a channel in this contract does not activate it. No destination, address, phone number, push endpoint, credential or provider token is carried by the lifecycle state or attempt plan.

A retry remains bound to the original channel. Switching channels requires a separately reviewed delivery decision rather than silently converting a failed attempt into another delivery path.

## Retry policy identity

The retry policy contains:

- an opaque policy reference;
- maximum attempt count;
- base retry delay;
- maximum retry delay.

The complete policy values are hashed into a policy-snapshot reference. Once an attempt has been planned, later retries must retain that exact snapshot. Reusing the same policy name with changed attempt limits or backoff values fails closed.

Attempt identity also binds the exact policy snapshot.

## Attempt planning

The initial state is `ready`.

A planned attempt:

- increments the attempt count;
- binds account, delivery intent and trigger episode;
- binds the channel permit;
- binds the exact retry-policy snapshot;
- receives a deterministic attempt reference;
- must be persisted by a future adapter before any external transport is invoked.

The contract itself performs no send.

## Transport observations

A future transport adapter may normalize one of four outcomes into this contract:

### Provider acknowledged

`provider_acknowledged` records a bounded provider acknowledgement reference.

The state continues to declare:

- `userDeliveryConfirmed: false`;
- `orderExecutionAllowed: false`.

Provider acceptance is not user-receipt evidence.

### Explicit retryable failure

A retry occurs only after an explicit normalized retryable failure.

The next-attempt timestamp uses deterministic exponential backoff capped by the reviewed policy.

Retry is denied when:

- the retry timestamp has not arrived;
- the maximum attempt count is reached;
- the retry policy snapshot changed;
- the channel changed;
- the new channel permit is invalid or expired.

When the attempt limit is exhausted, the lifecycle becomes terminal.

### Terminal failure

An authoritative terminal failure closes the lifecycle with a bounded failure code and outcome reference.

### Ambiguous transport

A timeout or other transport-unknown outcome becomes `ambiguous_manual_review`.

Automatic retry is forbidden because the original notification may already have reached the provider. This avoids duplicate notification delivery when the transport result is uncertain.

## Audit semantics

Each transition emits a deterministic metadata-only audit envelope.

Audit records carry:

- account scope;
- delivery intent;
- trigger episode;
- attempt identity and number;
- channel;
- permit reference;
- retry-policy reference;
- bounded outcome/decision references.

They always state:

- `transportExecutedByContract: false`;
- `userDeliveryConfirmed: false`;
- `orderExecutionAllowed: false`.

No Authorization value, cookie, API key, access token, destination, recipient, provider body or broker credential belongs in this contract.

## Explicit non-goals

This contract performs no:

- HTTP request;
- email send;
- SMS send;
- web-push send;
- service-worker activation;
- notification-vendor integration;
- queue publication;
- timer or scheduler;
- database write;
- Supabase call;
- provider polling;
- broker call;
- order placement.

The hosted NIVEDGE Development database connector remains independently blocked by PostgreSQL `28P01`, so this contract must not be represented as hosted persistence or live-notification evidence.

## Future integration requirements

A future reviewed persistence/transport adapter must:

1. persist `attempt_planned` state before an external send;
2. use the deterministic attempt reference as local idempotency evidence;
3. hold destination/credential material outside this lifecycle contract;
4. normalize provider responses into the narrow observation outcomes;
5. never convert ambiguous transport into automatic retry;
6. persist each resulting state/audit transition atomically;
7. keep provider acknowledgement separate from end-user delivery/read evidence;
8. keep notification delivery completely separate from broker/order execution.

## Verification

`scripts/test-background-alert-transport-lifecycle.mjs` verifies:

- a valid non-price/domain alert envelope reuses the same transport lifecycle;
- bounded common-envelope provenance and chronology;
- deterministic first-attempt identity;
- exact account/delivery-intent/channel-permit binding;
- permit validity windows;
- exact retry-policy snapshot binding;
- provider acknowledgement without user-delivery claims;
- explicit retryable failure with deterministic bounded backoff;
- early-retry rejection;
- channel-switch rejection;
- retry-policy drift rejection;
- retry exhaustion;
- terminal failure;
- ambiguous transport with no automatic retry;
- attempt/observation chronology and identity;
- secret/destination-free serialization;
- source guards against network, scheduler, database, notification and broker side effects.
