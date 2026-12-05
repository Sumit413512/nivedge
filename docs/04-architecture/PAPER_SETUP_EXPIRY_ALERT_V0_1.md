# NIVEDGE Setup Expiry Alert Contract v0.1

Date: 2026-12-05  
Scope: internal development contract only

## Purpose

This contract adds authoritative setup validity reminders and expiry-state alerts without inventing a new opportunity store, timer service or notification stack.

It is grounded in the existing validated `PaperSetupSnapshot` domain. That snapshot already binds:

- opportunity/version identity;
- instrument identity;
- direction and execution mode;
- publication timestamp;
- optional `validUntil`;
- source identity;
- captured timestamp;
- optional evidence metadata.

The alert evaluator therefore does not trust UI labels or free-form expiry text.

## Shared domain-alert transition

This slice extracts the common condition-to-episode transition mechanics into:

`src/modules/watchlists/background-domain-alert-condition.ts`

The shared primitive owns:

- account-scope binding;
- immutable alert-definition binding while an episode is active;
- monotonic episode evaluation chronology;
- waiting and re-arm transitions;
- temporary-unavailable preservation;
- first-trigger episode creation;
- first-trigger evidence retention;
- account notification-intent deferral/resume;
- sustained-trigger deduplication;
- generic transport-intent construction;
- the existing metadata-only background-alert audit envelope.

The paper stop/target evaluator from PR #379 is refactored to use this same primitive. Its existing regression remains authoritative for behavior preservation.

## Setup lifecycle

For a validated setup snapshot, the evaluator reports one of four lifecycle states:

- `no_expiry`;
- `before_reminder`;
- `reminder_window`;
- `expired`.

The policy contains a bounded reminder lead time of at most 30 days.

If `validUntil` is absent, both expiry-related alert definitions stay inactive. No expiry is fabricated.

## Reminder alert

The reminder alert becomes triggered when:

- a valid `validUntil` exists;
- evaluation occurs before `validUntil`;
- remaining validity is less than or equal to the reviewed reminder lead.

Before the reminder window it stays waiting.

If notification intent is off when the reminder first triggers, the original episode and deterministic trigger evidence remain retained. Enabling intent later during the same reminder window reuses that original episode and produces exactly one generic transport intent.

A sustained reminder window deduplicates after delivery is planned.

## Expired alert

At or after `validUntil`:

- the reminder episode is re-armed/removed;
- a separate expired-state alert triggers;
- the expired episode deduplicates while the setup remains expired.

Reminder and expired are deliberately separate alert identities because they represent different user actions and lifecycle states.

## Immutable-definition safety

The alert-definition reference binds the alert-relevant immutable setup identity and validity fields plus the exact reminder-policy identity. It intentionally excludes `capturedAt`: recapturing the same immutable opportunity version later must coalesce with the existing version-scoped reminder rather than manufacture a conflicting definition or duplicate notification.

While an alert episode is active, changing immutable setup validity, the reminder lead, or the reminder policy reference fails closed rather than silently mutating the meaning of an existing episode.

The evaluator still rejects evaluation timestamps earlier than the specific snapshot's `capturedAt`.

## Scope boundary

This slice covers setup validity reminder and the setup's expired state.

It does **not** infer current withdrawn/suspended/compliance-review state from an immutable historical setup snapshot. Those states require a separately validated current opportunity-state source before any alert may be emitted.

## Explicit non-goals

This contract performs no:

- cron/timer scheduling;
- queue publication;
- database write;
- Supabase call;
- current opportunity-status fetch;
- market-data request;
- service-worker operation;
- email/SMS/web-push send;
- paper mutation;
- broker call;
- order execution.

The evaluator only answers what should happen when an authoritative caller supplies a validated snapshot and an explicit evaluation time.

## Persistence boundary

The generic transport intent can enter the verified channel-permit/retry/transport-persistence stack.

The separate [Non-Price Alert Evaluation Persistence Command v0.1](./BACKGROUND_ALERT_NON_PRICE_PERSISTENCE_COMMAND_V0_1.md) now includes an explicit `paper_setup_expiry` validator. Reminder and reminder→expired transitions therefore have source-level atomic, receipt-idempotent, full-state compare-and-set persistence semantics while price-alert and paper-position episodes remain protected as unrelated state.

This is still a persistence **contract**, not hosted persistence. The NIVEDGE Development database connector remains blocked by PostgreSQL `28P01`; no hosted migration, database adapter, scheduler or notification-provider activation is claimed.

## Verification

`scripts/test-paper-setup-expiry-alert.mjs` verifies:

- validated setup-snapshot reuse;
- preservation of unrelated alert episodes;
- before-reminder waiting behavior;
- reminder-window trigger;
- notification-intent deferral and later resume;
- first trigger/evidence retention;
- generic transport-lifecycle reuse;
- sustained reminder deduplication;
- reminder-policy drift rejection;
- expiry transition re-arming the reminder and triggering a separate expired alert;
- sustained expired-state deduplication;
- missing-`validUntil` inactivity;
- evaluation-before-capture rejection;
- account-scope isolation;
- snapshot-validity drift rejection;
- secret/destination-free state;
- source guards against network/database/scheduler/notification/broker side effects.

Existing paper stop/target regression also runs after the shared-transition extraction to prove #379 behavior is preserved.
