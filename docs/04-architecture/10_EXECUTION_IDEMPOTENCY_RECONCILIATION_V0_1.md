# Execution Idempotency and Reconciliation Architecture v0.1

## MVP invariant
A live order is created only from an authenticated trader's explicit confirmation of a reviewed execution ticket. Expert actions cannot directly create live execution requests.

## State model
`draft -> awaiting_confirmation -> confirmed -> submitting -> broker_acknowledged|partially_filled|filled|rejected|cancelled|unknown_reconciling`.

`unknown_reconciling` is an authoritative product state, not an error placeholder.

## Review and confirmation lifecycle
- A new execution intent starts at `draft` with `orderDraftVersion = 1`.
- Preparing review revalidates the canonical order and moves only `draft -> awaiting_confirmation`.
- Editing quantity/order type/price/trigger while in `draft` or `awaiting_confirmation` returns the intent to `draft` and increments `orderDraftVersion`.
- Confirmation is valid only for the same authenticated user and the exact reviewed `orderDraftVersion`, before the intent expiry boundary.
- Confirmation is single-use: consumption binds the same intent/user/version and moves `confirmed -> submitting`; a second consumption is invalid.
- Pure domain functions do not invent current time, authorize a user, satisfy TOTP/AAL2, or submit to a broker. Those controls remain server-side prerequisites.
- Persistence must commit the consumed confirmation, intent `submitting` transition and durable submission-attempt identity atomically before external broker submission.

## Execution intent validity window
The execution intent uses one half-open validity interval: `createdAt <= actionTime < expiresAt`.
- review/confirmation/consumption, final pre-trade evaluation and durable dispatch must all occur before `expiresAt`;
- at the exact `expiresAt` instant the intent is expired and cannot authorize a new dispatch;
- malformed persisted windows where `expiresAt <= createdAt` fail closed;
- durable dispatch revalidates the window even after pre-trade succeeds;
- broker-command reconstruction revalidates persisted `dispatchedAt` so forged or corrupted post-expiry dispatch evidence cannot produce an outbound command;
- broker outcomes/reconciliation may arrive after expiry because they describe an order that was already validly dispatched before expiry.

## Confirmation snapshot
At confirmation persist an immutable snapshot/reference containing:
- user and broker connection reference;
- exact opportunity/version;
- instrument/provider instrument reference;
- side, quantity, order type and limit/trigger fields where applicable;
- displayed market/price timestamp where available;
- risk acknowledgement/legal version references;
- confirmation timestamp;
- client-generated request correlation plus server execution-intent ID.

## Idempotency
A consumed confirmation creates one logical submission identity. The domain derives a deterministic, versioned local idempotency reference from the execution-intent ID, exact order-draft version and confirmation ID. Reconstructing the same logical submission after a request retry therefore yields the same idempotency reference rather than inventing a new logical order.

The durable submission attempt carries:
- attempt ID;
- exact intent/user/broker/draft-version binding;
- exact broker-connection identity that is copied into the eventual submission command and any reconciliation request;
- confirmation ID;
- stable idempotency reference;
- canonical order snapshot;
- preparation/dispatch/outcome timestamps;
- provider code;
- all four live-execution control references plus their evaluation time;
- pre-trade policy reference, evidence references, evaluation time, reference price, estimated notional and observed explicit-price deviation;
- provider-readiness evaluation time, policy reference, environment evidence reference and static-IP proof where required;
- provider-order-compatibility evaluation/policy/reference, exact provider instrument/segment/order/product/validity codes, instrument evidence provenance/validity, quantity-step/lot and tick-size evidence;
- optional provider request/order identifiers;
- terminal rejection reason when the provider authoritatively rejects.

Persistence must eventually enforce uniqueness/atomicity for the logical submission reference when the dedicated Nivedge database is available. Until issue #16 is resolved, the domain contract and CI tests define this invariant without applying database DDL.

Provider adapters map the logical submission identity into a deterministic Nivedge provider-correlation reference where the reviewed broker contract supports a tag/correlation field. The current canonical identity is a 20-character `NV` + 18 uppercase-hex value derived from the exact intent/attempt/connection/provider/idempotency tuple. It is stamped into Upstox/Zerodha `tag` and Dhan `correlationId`. This correlation improves recovery evidence but is not interpreted as provider-side idempotency; Nivedge still never treats a timeout as permission to create a new logical submission.

## Submission algorithm
1. Re-auth/authorize trader and connection ownership.
2. Lock/read execution intent and verify it remains eligible to submit.
3. Re-run exact opportunity/order version, broker capability and current evidence checks.
4. Atomically persist consumed confirmation, intent `submitting` state and the durable logical submission attempt in `prepared`.
5. Choose the intended dispatch timestamp and evaluate resource-bound kill controls, provider-neutral pre-trade safety, provider-execution readiness and provider-order compatibility at that same logical instant.
6. If any policy blocks, leave the attempt non-dispatched; no broker command exists.
7. If all four permits succeed, persist the one-way `prepared -> dispatched` transition together with durable kill-control, pre-trade, provider-readiness and provider-compatibility proof.
8. Derive the broker command only from that dispatched attempt/order snapshot/idempotency/safety evidence, including the exact durable broker connection. The execution adapter receives that bound command rather than a separate connection argument. A pure provider encoder creates the reviewed provider request shape; a second pure transport planner binds the reviewed provider origin/auth shape plus an opaque exact-connection credential reference. Neither layer performs HTTP.
9. Normalize the raw provider placement observation through the provider-specific pure normalizer and store only `broker_acknowledged`, authoritative `rejected`, or `unknown_reconciling`.
10. If the process crashes after durable dispatch but before an outcome is stored, recovery treats the dispatch as uncertain and reconciles it; it does not resend.
11. Reconcile from provider order/fill APIs/postbacks using the original local submission attempt. A provider order ID is used when available; otherwise the provider-bound correlation identity drives the reviewed fallback path (Upstox tag history, Dhan correlation lookup, or Zerodha daily orderbook with exact tag filtering). Absence of a provider order ID never authorizes a resend.

## Broker connection identity binding
The broker account selected by the user is a resource identity, not an ambient transport parameter.
- `ExecutionSubmissionCommand` embeds the exact `brokerConnectionId` already bound to the intent and durable attempt;
- `ExecutionSubmissionReconciliationContext` embeds the same connection ID for ambiguous-outcome recovery;
- `BrokerExecutionAdapter.submitOrder` accepts only the bound command;
- `BrokerExecutionAdapter.reconcileSubmission` accepts only the bound reconciliation request;
- callers cannot supply a second loose connection ID that could accidentally route an otherwise valid command through another broker account.

Read-only broker evidence APIs may still accept an explicit connection ID because they are not executing a pre-confirmed command; live submission/reconciliation use the bound execution resource instead.

## Broker connection freshness
An `active` connection label is necessary but not sufficient for live dispatch. Final pre-trade safety also requires recent successful broker-connection sync evidence.
- the active policy defines `maxBrokerConnectionSyncAgeSeconds`;
- missing successful-sync evidence blocks dispatch;
- future-dated sync evidence is malformed and fails closed;
- evidence exactly at the maximum age remains valid, while older evidence is stale;
- the allowed pre-trade permit carries both the successful-sync timestamp and the policy freshness bound;
- durable dispatch persists both values and recomputes freshness at the dispatch timestamp;
- broker-command reconstruction recomputes freshness from the persisted proof, so forged or corrupted stale evidence cannot produce an outbound command.

This remains provider-neutral freshness evidence. Provider-specific session/token validity, exchange connectivity and broker-side risk checks remain additional adapter/runtime requirements.

## Provider-execution readiness
Before a live broker command can exist, Nivedge must prove that the provider integration environment is itself ready for order mutation at the intended dispatch instant.
- explicit live-access approval is required; documentation availability never implies production permission;
- required server-side provider credential/configuration must be present, but no secret value is exposed to the domain/UI;
- where provider policy requires static IP for order mutation, dispatch-time environment evidence must include the observed outbound IP, registered provider IP identities and an evidence reference;
- the observed outbound IP must exactly match registered evidence;
- provider requirements, environment evidence and kill/pre-trade/provider-compatibility permits must all target the same provider and dispatch timestamp;
- the durable attempt stores provider-readiness policy/environment/static-IP proof;
- broker-command reconstruction rejects missing or inconsistent persisted readiness proof.

This layer still does not perform provider HTTP calls, validate exchange-specific lot/tick/price-band rules, or substitute for legal/partnership approval. It only prevents Nivedge from constructing a broker command when required provider/deployment prerequisites are unproven.

## Provider submission transport planning
A transport plan is a server-side description of a future allowed send operation, not the send operation itself.
- provider origin, path, content type and non-secret headers come from a reviewed runtime-frozen allowlist;
- the encoded request is regenerated from the connection-bound command and explicit encoding context;
- credential material is represented only by an opaque server-side credential-bundle reference bound to the same provider and broker connection;
- the plan contains no credential-bearing HTTP header and no provider secret/token value;
- the planner has no network primitive;
- the plan always forbids automatic retry and requires reconciliation before any potential resubmission after dispatch ambiguity;
- the deterministic transport-plan reference identifies the same logical submission policy binding but does not convert local idempotency into provider-side replay safety.

## Submission response normalization
Provider placement responses are not trusted as domain state directly.
- a trustworthy provider order identity may establish `broker_acknowledged` only;
- acknowledgement is never promoted to `partially_filled` or `filled` from placement response alone;
- Dhan `REJECTED`/`EXPIRED` are explicit terminal placement outcomes and normalize to `rejected`;
- Upstox responses containing an unexpected number of order IDs remain ambiguous rather than selecting one ID;
- any transport-unknown, non-2xx, malformed or future-unknown provider state becomes `unknown_reconciling` unless the provider contract gives authoritative terminal evidence;
- `unknown_reconciling` is non-retry-safe and must enter the original reconciliation path.

## Reconciliation
Reconciliation is periodic/event-driven and also triggered after uncertain responses. It compares provider order/fill truth with the durable local submission attempt, including intent ID, attempt ID, exact broker connection ID, provider code, deterministic provider-correlation reference, idempotency reference, canonical order snapshot and submission time. Provider order/request IDs are optional lookup evidence rather than mandatory prerequisites.

A reconciliation result is applied through one of three explicit outcomes:
- `still_unknown`: the intent and attempt remain `unknown_reconciling`; the reconciliation check timestamp advances monotonically and automatic resubmission remains prohibited.
- `conflict`: the intent and attempt remain `unknown_reconciling`; the conflict reason and normalized/deduplicated candidate provider-order IDs are retained for further reconciliation/manual review.
- `matched`: a provider order ID is mandatory and must not conflict with any provider order/request identity already recorded on the attempt. The provider result must normalize to `broker_acknowledged`, `partially_filled`, `filled`, `cancelled` or `rejected`; matched rejection also requires an authoritative rejection reason.

A matched result establishes provider-order association but does not turn acknowledgement into fill evidence. The execution intent advances only to the normalized provider state supported by reconciliation evidence, while the durable attempt retains the provider association/reconciliation timestamp.

The reconciliation transport planner is pure and performs no HTTP: known provider order IDs use direct provider lookup; lost-order-ID recovery uses exact provider-correlation evidence. It never matches solely from similar price, quantity, instrument or timestamp evidence.

Raw provider reconciliation responses pass through a separate pure fail-closed normalizer before they can become domain reconciliation outcomes. The normalizer requires exact provider/order/correlation identity, binds returned quantity to the original Nivedge order, uses provider-reported filled quantity to distinguish acknowledgement/partial/full execution, treats multiple orders for one Nivedge correlation as conflict evidence, and refuses to collapse partial-fill-plus-cancel/reject evidence into a fill-blind terminal state. Malformed, non-2xx, transport-unknown and future/unsupported provider states remain `still_unknown`; the normalizer performs no HTTP and reads no credentials.

Provider callbacks/postbacks are wake-up signals for that authoritative reconciliation path, not execution state transitions. In the provider contracts reviewed on 2026-10-01, Upstox requires an open webhook endpoint and does not provide callback authentication in the order-webhook payload contract; Zerodha includes a checksum that must be verified at a future secret-bearing server boundary before it can be treated as authenticated; Dhan's reviewed postback payload contract does not document a cryptographic payload signature. The pure callback trigger normalizer therefore extracts only candidate provider order identity, canonical Nivedge correlation when present, provider status as an opaque hint and a deterministic payload fingerprint for best-effort duplicate suppression. Every accepted callback still requires exact local durable submission/broker-connection binding plus an authoritative provider reconciliation lookup; callbacks never authorize automatic resubmission and never become acknowledgement/fill/cancel/reject truth directly. Provider-supplied timestamps are retained only inside the fingerprint and are not used to invent ordering or chronology at this boundary.

Duplicate provider events are deduplicated by provider/event/order/fill identifiers plus connection context. `still_unknown` and `conflict` remain non-retry-safe states: they require further reconciliation/manual review rather than automatic resubmission.

## Compensation prohibition
Nivedge never automatically places an opposite trade to 'undo' a duplicated/incorrect external order. Corrective live orders require an explicit approved action/user confirmation appropriate to the incident.

## Kill controls
Global live-execution disable, provider disable, account-connection disable and opportunity disable are separate controls. Disabling submission does not delete evidence/history.

The executable policy is fail closed:
- all four scopes must be explicitly present and enabled;
- provider control must match the exact provider selected for submission;
- account control must match the execution intent's broker connection;
- opportunity control must match the exact immutable opportunity version;
- disabled controls require an explicit retained reason and may produce multiple simultaneous blockers;
- a live-execution permit binds the exact execution intent, provider, connection and opportunity plus the four control references;
- kill-control, final pre-trade, provider-readiness and provider-order-compatibility evaluations occur at the same logical timestamp used for the `prepared -> dispatched` transition;
- a blocked policy means the attempt remains non-dispatched and no broker command can be constructed;
- the dispatched attempt durably carries provider/control references, pre-trade policy/evidence references, provider-readiness policy/environment/static-IP proof and provider-compatibility/instrument proof;
- broker-command creation reconstructs from that durable proof and rejects missing or inconsistent safety evidence.

Kill controls do not replace authenticated ownership, capability authorization, fresh TOTP/AAL2 or pre-trade safety. The pre-trade permit does not replace provider readiness, and provider readiness does not replace exchange-specific lot-size, tick-size, price-band, entitlement or final broker risk checks. All four dispatch permits are independent fail-closed layers that must be durably associated with the outbound dispatch.

## Test matrix
Duplicate click/request, retry after timeout, broker 5xx, rate limit, provider reject, acknowledgement lost, delayed postback, partial fill, cancel race, stale opportunity, token expiry, network partition, duplicate webhook, broker status mismatch and restart during submission.