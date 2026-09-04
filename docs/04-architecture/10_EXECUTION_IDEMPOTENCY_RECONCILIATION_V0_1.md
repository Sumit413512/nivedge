# Execution Idempotency and Reconciliation Architecture v0.1

## MVP invariant
A live order is created only from an authenticated trader's explicit confirmation of a reviewed execution ticket. Expert actions cannot directly create live execution requests.

## State model
`draft_intent -> review_ready -> confirmed -> submitting -> acknowledged/open|partial|filled|rejected|cancelled|unknown_reconciling`.

`unknown_reconciling` is an authoritative product state, not an error placeholder.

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
Each intent gets a server-generated stable idempotency key. A retry after network/client timeout reuses the existing execution intent; it does not create another order intent.

Provider adapters use broker-supported idempotency/client-order/tag fields where available. If a provider lacks true idempotency, Nivedge prevents duplicate submission through durable local state and reconciles provider order books before allowing a retry.

## Submission algorithm
1. Re-auth/authorize trader and connection ownership.
2. Lock/read execution intent and verify it is eligible to submit.
3. Re-run stale/version/capability checks.
4. Atomically transition local intent to `submitting` with attempt record.
5. Submit through provider adapter.
6. Store provider acknowledgement/order reference if returned.
7. Classify response: authoritative reject/acknowledge or uncertain.
8. If uncertain, move to `unknown_reconciling`; never mark failed solely because HTTP timed out.
9. Reconcile from provider order/fill APIs/postbacks.

## Reconciliation
Reconciliation is periodic/event-driven and also triggered after uncertain responses. It compares provider order/fill truth with local attempts/events, records discrepancies, and updates state monotonically where possible.

Duplicate provider events are deduplicated by provider/event/order/fill identifiers plus connection context.

## Compensation prohibition
Nivedge never automatically places an opposite trade to 'undo' a duplicated/incorrect external order. Corrective live orders require an explicit approved action/user confirmation appropriate to the incident.

## Kill controls
Global live-execution disable, provider disable, account-connection disable and opportunity disable are separate controls. Disabling submission does not delete evidence/history.

## Test matrix
Duplicate click/request, retry after timeout, broker 5xx, rate limit, provider reject, acknowledgement lost, delayed postback, partial fill, cancel race, stale opportunity, token expiry, network partition, duplicate webhook, broker status mismatch and restart during submission.