# NIVEDGE Non-Price Alert Evaluation Persistence Command v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract extends the verified background-alert persistence architecture to reviewed non-price alert families without weakening the existing price-specific persistence boundary from PR #372.

The reviewed supported families are:

- `paper_position_boundary`;
- `paper_setup_expiry`;
- `broker_connection_attention`.

Future current-opportunity-state families must be added through explicit family validators rather than accepted as arbitrary generic transport payloads.

## Why this is separate from PR #372

PR #372 validates price-specific delivery-intent fields such as instrument identity, direction, target and current price.

The generic transport envelope from PR #378 intentionally does not carry those price-only fields.

Replacing PR #372 with generic validation would therefore weaken the price boundary. This contract instead keeps #372 intact and adds a separate non-price command with family-specific validation.

## Shared state and CAS

The non-price command uses the exact existing `BackgroundAlertEvaluationState` and the exact existing evaluation-state snapshot fingerprint.

Each command requires:

- command receipt absent;
- the complete persisted account evaluation state to match the exact previous snapshot;
- each new delivery-intent reference to be absent;
- each new audit reference to be absent.

The command declares:

- `atomicity: all_or_nothing`;
- `retrySemantics: receipt_idempotent`;
- `conflictSemantics: reload_and_recompute`.

A future adapter must apply all preconditions and writes transactionally.

## Cross-family isolation

Price and non-price episodes share the same account-scoped evaluation state.

A `paper_position_boundary` command is therefore permitted to change only the reviewed paper namespaces:

- `paper-stop:...`;
- `paper-target:...`.

Every unrelated episode is canonicalized and fingerprinted before/after the transition. Any change to a price-alert or another-family episode fails closed.

This prevents one family worker from silently overwriting another family's alert state.

## Setup expiry family validation

Setup reminder/expired episodes must use the reviewed namespaces for:

- `setup-reminder:...` and `setup-expired:...` alert IDs;
- setup-expiry definition references;
- setup-expiry episode references;
- retained setup-expiry trigger evidence;
- setup-expiry delivery intents.

The validator accepts only the setup-expiry event/reason combinations emitted by the reviewed evaluator, including reminder waiting, reminder-to-expired re-arm, reminder/expired trigger start, notification-intent deferral, sustained deduplication and reminder/expired delivery planning.

A setup-family command may change only setup reminder/expired episodes. Price-alert episodes and paper-position boundary episodes remain unrelated state and must be byte-equivalent under the shared canonical fingerprint before and after the transition.

The reminder-window and reminder→expired transitions both reuse the exact shared full-state CAS and receipt-idempotent command semantics.

## Broker connection attention family validation

Broker-attention episodes must use the reviewed namespaces for:

- `broker-reauth:...`;
- `broker-degraded:...`;
- `broker-disconnected:...`;
- `broker-revoked:...`;
- `broker-sync-missing:...`;
- `broker-sync-stale:...`;
- broker-attention definition, episode, trigger-evidence and delivery-intent references.

The persistence command accepts only the broker evaluator's reviewed audit reasons: stale/future connection evidence, attention clearing, reauthorization, degraded state, unexpected disconnected/revoked state, missing/stale sync, notification-intent deferral, sustained-trigger deduplication and transport-intent planning.

Persistence does not infer whether a disconnect/revocation was intentional. That distinction remains owned by the validated broker-attention evaluator, which emits disconnected/revoked trigger evidence only when explicit matching unexpected-disruption evidence exists. The persistence boundary only validates the resulting bounded family namespace and intent/audit binding.

A broker-attention command may change only broker-attention episodes. Price, paper-position and setup-expiry episodes remain unrelated state and must retain the exact shared canonical fingerprint.

## Paper family validation

Paper episodes must use the reviewed namespaces for:

- alert definition;
- trigger episode;
- retained trigger evidence;
- delivery intent.

Paper episodes must retain trigger evidence and may use only:

- `deferred_intent`;
- `planned`.

The paper family does not use `deferred_rate` in this contract.

A delivery intent must bind the exact planned episode:

- same account;
- same alert ID;
- same episode reference;
- same delivery-intent reference;
- same retained trigger-evidence reference;
- `observedAt` equal to the episode's first-trigger timestamp.

## Audit validation

The command accepts only the existing background-alert audit version and safety flags.

For the paper family it allows only the reviewed event/reason combinations produced by PR #379, including:

- stale/future mark unavailable;
- waiting/re-arm;
- stop-loss or target trigger start;
- notification-intent deferral;
- sustained-trigger deduplication;
- stop-loss or target delivery-intent planning.

The audit reference is recomputed from reviewed fields. Tampered content with an old audit reference fails closed.

Every new delivery intent must have exactly a matching `alert_delivery_planned` audit reference in the same command, and every planned-delivery audit must bind a newly inserted delivery intent.

## Privacy and safety boundary

The command contains only account-scoped metadata and opaque deterministic references.

It carries no:

- Authorization headers;
- cookies;
- API keys;
- access tokens;
- email addresses;
- phone numbers;
- push endpoints;
- notification message bodies;
- provider credentials;
- broker credentials.

The contract always reports:

- `databaseExecutedByContract: false`;
- `transportExecutedByContract: false`;
- `orderExecutionAllowed: false`.

## Explicit non-goals

This contract performs no:

- Supabase/database connection;
- SQL execution;
- migration;
- scheduler/timer;
- queue publication;
- provider poll;
- web-push/email/SMS send;
- service-worker operation;
- paper-position close;
- broker call;
- order placement.

The hosted NIVEDGE Development database connector remains blocked by PostgreSQL `28P01`, so this source contract is not hosted persistence evidence.

## Future adapter requirements

A future hosted adapter must:

1. enforce the exact full-state compare-and-set;
2. preserve family-scoped delivery-intent uniqueness;
3. preserve audit and command-receipt uniqueness;
4. enforce account ownership/RLS at the database boundary;
5. reject stale state instead of last-write-wins overwrite;
6. keep non-price family validators authoritative;
7. keep persistence success separate from transport/provider acknowledgement;
8. keep alert delivery separate from broker/order execution.

## Verification

`scripts/test-background-alert-non-price-persistence-command.mjs` verifies:

- deterministic receipt-idempotent commands;
- exact shared evaluation-state CAS fingerprint reuse;
- valid paper-boundary trigger persistence;
- valid setup reminder and reminder→expired persistence;
- valid broker degraded/unexpected-disconnect attention persistence;
- waiting/no-expiry cycles with no delivery intent;
- unrelated price-alert episode preservation;
- rejection of unrelated-family state mutation;
- previous/next paper-family namespace validation;
- setup-family namespace/reason validation;
- broker-attention namespace/reason validation;
- paper, setup and broker-attention delivery-intent to planned-episode binding;
- cross-family isolation between price, paper-position, setup-expiry and broker-attention episodes;
- duplicate intent/audit rejection;
- one-to-one new delivery-intent / planned-audit binding;
- family-specific audit reason allowlists and audit-reference recomputation;
- command/evidence chronology;
- unsupported family rejection;
- secret/destination-free serialization;
- source guards against database, network, scheduler, notification and broker side effects.
