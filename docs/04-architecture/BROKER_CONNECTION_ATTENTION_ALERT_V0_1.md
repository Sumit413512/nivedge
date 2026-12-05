# NIVEDGE Broker Connection Attention Alert Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract adds the Stage 8 broker-connection attention alert family on top of NIVEDGE's existing provider-neutral `BrokerConnectionSummary` domain.

It does **not** use the public broker-readiness marketing/configuration surface. Public provider readiness describes integration availability; it is not evidence about a customer's current broker connection.

The alert contract instead accepts a timestamped, source-referenced snapshot of the current connection summary. A future trusted server adapter must build that snapshot from the reviewed private connection/session boundary.

## Snapshot boundary

A `BrokerConnectionAttentionSnapshot` contains:

- an explicit snapshot version;
- one provider-neutral `BrokerConnectionSummary`;
- snapshot observation time;
- an opaque source reference.

The alert boundary revalidates:

- connection ID and broker code;
- supported connection status;
- supported, unique broker capabilities;
- `requiresReauthorization`;
- optional last-successful-sync timestamp;
- snapshot chronology;
- bounded source reference.

A `reauthorization_required` status without `requiresReauthorization=true` fails closed.

A last-successful-sync timestamp later than the snapshot observation also fails closed.

`disconnected` and `revoked` are not automatically failure alerts. They require separate bounded `unexpectedDisruption` evidence whose kind matches the connection status and whose observation does not postdate the connection snapshot. Without that explicit failure evidence, the status is treated as intentional/non-alerting so a user-initiated disconnect or revocation does not create a warning.

## Attention precedence

Exactly one current attention condition is selected from a fresh snapshot, in this order:

1. unexpected revoked (with matching disruption evidence);
2. unexpected disconnected (with matching disruption evidence);
3. reauthorization required;
4. degraded;
5. active connection with no successful sync evidence;
6. active connection with stale successful-sync evidence.

Pending authorization and a healthy active connection do not create an attention episode.

The precedence prevents one snapshot from producing several competing notifications for the same connection problem.

## Freshness

The policy defines:

- maximum connection-snapshot age;
- maximum successful-sync age for an active connection.

A snapshot observed after the evaluation clock is `future`.

A snapshot older than the allowed snapshot age is `stale`.

Future/stale snapshots never create a new delivery intent. Existing active broker-attention episodes are preserved through unavailable evidence so a monitoring gap does not falsely clear/re-arm an issue.

## Shared alert state

Each attention condition receives a stable connection-scoped alert namespace:

- `broker-revoked:...`;
- `broker-disconnected:...`;
- `broker-reauth:...`;
- `broker-degraded:...`;
- `broker-sync-missing:...`;
- `broker-sync-stale:...`.

The family reuses the existing account-scoped background-alert episode state and the shared domain-alert transition from PR #384.

When the authoritative current condition changes:

- the prior condition is re-armed/cleared;
- the new condition starts a separate episode;
- unrelated price, paper-position and setup-expiry episodes remain unchanged.

## Notification intent and transport

The existing account notification intent remains metadata, not authorization.

If notification intent is off, the first trigger episode/evidence is retained without emitting a transport intent.

If intent later becomes enabled while the same condition remains active, that original episode and trigger evidence are reused.

Ready delivery uses the generic `BackgroundAlertTransportIntent` and can enter the already verified channel-permit/retry lifecycle.

No destination, credential or provider token is part of this alert contract.

## Explicit non-goals

This contract performs no:

- database read or write;
- Supabase call;
- broker API call;
- provider polling;
- WebSocket subscription;
- scheduler/timer;
- queue publication;
- email/SMS/web-push send;
- service-worker activation;
- broker disconnect/reconnect;
- credential mutation;
- order placement or modification.

It also does not claim that a browser/user-facing broker connection is currently available merely because a provider appears in public readiness configuration.

## Current source boundary

The repository already contains private broker credential/session and scoped runtime contracts, but no production notification scheduler/current-connection adapter is activated.

A future broker-attention source adapter must:

1. load the current account-owned broker connection through a trusted server/private boundary;
2. normalize it into `BrokerConnectionSummary`;
3. attach an authoritative observation timestamp and opaque source reference;
4. enforce account ownership before evaluation;
5. never expose broker credentials or raw provider responses to the alert contract.

The reviewed non-price persistence command now includes an explicit `broker_connection_attention` family validator. It reuses the exact shared evaluation-state CAS fingerprint, validates broker alert/definition/episode/evidence/delivery namespaces, allowlists the evaluator's audit reasons, preserves unrelated alert families and remains receipt-idempotent. It does not reconstruct connection state or create an alert from a raw broker status.

The hosted NIVEDGE Development database connector remains blocked by PostgreSQL `28P01`; this source contract is not hosted monitoring evidence.

## Verification

`scripts/test-broker-connection-attention-alert.mjs` verifies:

- pending-authorization and healthy-active no-alert cases;
- missing successful-sync attention;
- notification-intent deferral/resume with first-trigger evidence retention;
- sustained-trigger deduplication;
- recovery/re-arm;
- stale-sync attention;
- degraded attention;
- degraded → reauthorization transition;
- intentional disconnected/revoked states with no alert;
- unexpected disconnected/revoked attention only with matching disruption evidence;
- disruption-evidence kind/chronology rejection;
- stale/future snapshot preservation;
- malformed reauthorization/status/capability/chronology rejection;
- unrelated alert-state preservation;
- generic transport-lifecycle reuse;
- secret/destination-free serialization;
- source guards against database/network/scheduler/notification/broker/order side effects.

`scripts/test-background-alert-broker-attention-persistence.mjs` separately verifies broker-family persistence, shared-state CAS, cross-family isolation, intentional disconnect suppression, unexpected-disruption delivery persistence, audit/intent binding and source-only safety.
