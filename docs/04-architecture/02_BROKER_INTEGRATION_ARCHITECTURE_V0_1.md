# Nivedge Broker Integration Architecture — v0.1

## Principles
- Broker-owned authentication surfaces only.
- No broker password collection/storage.
- Capability-driven adapters; do not assume every broker supports the same order types, token lifecycle, static-IP rules or callbacks.
- Read evidence and live execution are separately permissioned capabilities.

## Candidate first integrations from current official documentation
### Upstox
- OAuth 2.0 authorization-code flow.
- Orders/trading, portfolio, streaming and sandbox documented.
- Static-IP/algo controls documented.

### Zerodha Kite Connect
- Broker login → request token → server-side checksum/token exchange.
- Orders, trades, holdings/positions and postbacks documented.
- API secret must remain on remote backend.

### DhanHQ
- Individual and Partner API categories; partner category explicitly targets platforms/fintechs.
- Orders/trades/portfolio APIs documented.
- Order placement/modification/cancellation includes static-IP requirements in current docs.

Production integration requires broker approval/terms and compliance review; documentation availability is not partnership authorization.

## Adapter contract
`authorize()`
`handleCallback()`
`disconnect()`
`getConnectionHealth()`
`getProfile()`
`getFunds()`
`getHoldings()`
`getPositions()`
`getOrders()`
`getTrades()`
`getOrder(orderId)`
`placeOrder(intent)` — optional capability
`modifyOrder()` — optional
`cancelOrder()` — optional
`getQuote()` — entitlement-dependent
`verifyWebhook()`
`normalizeWebhook()`

## Capability flags
- read_orders
- read_trades
- read_positions
- read_holdings
- order_place
- order_modify
- order_cancel
- postbacks
- websocket_orders
- market_quotes
- margin_estimate
- sandbox
- static_ip_required
- algo_registration_metadata_required

## Token/security handling
- OAuth `state` is high-entropy, single-use and bound to authenticated user/session.
- Authorization codes are exchanged server-side and never logged.
- Access/refresh tokens are encrypted at rest in a server-only secret store/private schema.
- Browser receives connection IDs/status, never usable broker tokens.
- Disconnect revokes token if broker supports revocation, then deletes/invalidates local secret.

## Canonical order validation boundary
Before a provider adapter receives an order, Nivedge validates a provider-neutral canonical draft:
- canonical market, side, order type and product type must be from explicit allowlists;
- instrument symbol and canonical/provider instrument identifiers must be non-empty and normalized;
- quantity must be a positive safe integer;
- market orders carry neither limit nor trigger price;
- limit orders require only a positive finite limit price;
- stop-market orders require only a positive finite trigger price;
- stop-limit orders require both positive finite limit and trigger prices.

These checks are generic domain invariants only. Provider/exchange-specific lot-size multiples, tick size, price bands and other broker/exchange-specific rules remain mandatory adapter/provider checks rather than assumptions in the shared domain.

## Provider-neutral pre-trade safety boundary
Final live dispatch uses current evidence and an explicit policy reference. The provider-neutral layer:
- binds the exact execution intent, user, order-draft version, broker connection, provider and immutable opportunity version;
- requires the opportunity to be published, live and still within its explicit validity window;
- requires an active broker connection with no reauthorization flag and current `order_place` capability;
- requires market/reference evidence for the exact canonical instrument, a policy-allowed market state and evidence freshness inside a configured maximum age;
- enforces configured maximum quantity and estimated notional without hard-coding a product-specific limit;
- checks explicit limit/trigger prices against a configured maximum deviation from the supplied reference price;
- requires exact risk-acknowledgement and disclosure-version evidence;
- supports policy-driven required/optional margin evidence, while stale or known-insufficient supplied margin evidence blocks submission;
- returns structured blockers for valid-but-unsafe conditions and rejects malformed/cross-resource evidence as validation errors.

Policy thresholds are configuration/evidence, not invented constants in the shared code. Provider/exchange-specific lot sizes, tick sizes, price bands, auction/after-market behavior, margin formulas and entitlement rules remain adapter/provider responsibilities.

A review-screen preflight is informative only. The authoritative kill-control, pre-trade, provider-readiness and provider-order-compatibility decisions are evaluated again at the intended dispatch timestamp.

## Provider-execution readiness boundary
Provider-neutral order safety is not enough to prove that Nivedge's deployment is operationally permitted to call a broker's live order endpoint. A separate provider-readiness policy therefore checks deployment/configuration evidence at the exact dispatch timestamp.

The readiness layer:
- binds the same provider targeted by kill-control and pre-trade permits;
- requires explicit live provider access approval rather than assuming documentation availability equals production permission;
- requires server-side credential/configuration presence when the provider policy requires it, without exposing secret values;
- requires dispatch-time outbound static-IP evidence when provider order mutation requires a registered/whitelisted IP;
- proves the observed outbound IP matches one of the provider-registered IP identities;
- retains provider policy, environment and static-IP evidence references on the durable dispatched attempt;
- is revalidated during broker-command reconstruction so persisted/tampered IP proof cannot silently authorize submission.

As of the 2026-09-30 documentation review, current Upstox, Zerodha Kite Connect and DhanHQ order-mutation policies all require registered/whitelisted static-IP handling. The shared readiness contract records that requirement without enabling broker HTTP execution.


## Provider-order compatibility boundary
Provider readiness proves that Nivedge is operationally allowed/configured to call a broker; it does not prove that a particular canonical order is valid for that provider/instrument. A separate fourth permit therefore:
- binds the exact intent/user/broker/opportunity/order-draft version and provider;
- requires current provider instrument/contract evidence for the exact canonical instrument;
- maps only reviewed provider market/segment, product, order-type and DAY/IOC validity codes;
- retains provider instrument evidence provenance plus explicit validity timestamps;
- checks quantity against provider quantity-step/lot evidence and price-bearing orders against provider tick-size evidence;
- rejects missing/expired evidence, ambiguous mappings and product/order combinations not authorized by current instrument evidence;
- keeps MARKET and STOP_MARKET live execution disabled until provider market-protection semantics are explicitly modeled.

Lot size, tick size and provider instrument identity are evidence inputs, not constants guessed from memory.

## Provider-order encoding boundary
After the four dispatch permits succeed and the durable broker command is reconstructed, a pure module may encode that approved command into the reviewed provider request shape:
- Upstox V3: POST `/v3/order/place`, JSON body;
- Zerodha Kite Connect: POST `/orders/regular`, form-encoded body;
- DhanHQ V2: POST `/v2/orders`, JSON body with explicit server-supplied `dhanClientId`.

The encoder performs no HTTP calls and reads no provider credentials. It rejects provider/context drift, missing provider mapping evidence, quantity-step tampering and order types outside the currently live-enabled priced-order subset. Encoding a payload is not broker submission and creates no live order.

## Live execution flow
1. User opens an eligible opportunity and Nivedge creates an execution intent bound to the immutable opportunity version.
2. Server maps the canonical instrument to provider context and may run a non-authoritative preflight for review UX.
3. UI displays the complete order ticket, current quote/reference context, risk disclosures and available margin/cost evidence without claiming submission.
4. User explicitly confirms after required fresh TOTP/AAL2 step-up; confirmation binds the exact user/intent/order-draft version.
5. Server consumes confirmation once and creates the durable logical submission attempt in `prepared`.
6. At one intended dispatch timestamp, server evaluates resource-bound kill controls, final provider-neutral pre-trade safety, provider-execution readiness and provider-order compatibility from current evidence.
7. Only if all four permits succeed, persist `prepared -> dispatched` together with all four proof sets, reference price and estimated notional.
8. Reconstruct the broker command only from that safety-authorized durable attempt, then encode the reviewed provider-specific request shape from the command plus explicit server context where required.
9. A later approved provider HTTP client may submit that encoded request exactly once with the stable idempotency/correlation evidence; Gate 4 does not activate that network step.
10. Normalize the raw provider observation through the pure provider submission normalizer, then persist only the domain-owned outcome: acknowledged, authoritative rejection or `unknown_reconciling`.
11. Webhook/polling reconciliation records provider order/fill truth; ambiguous outcomes never trigger blind resubmission.

## Provider submission-response normalization
Raw broker placement responses are treated as untrusted external input and never flow directly into execution state.
- Upstox V3 requires one trustworthy `data.order_ids` entry for acknowledgement; zero/malformed/unexpected multiple IDs remain `unknown_reconciling`.
- Zerodha requires one trustworthy `data.order_id` for acknowledgement; placement success never means exchange execution.
- Dhan requires a trustworthy `orderId` and known `orderStatus`; `REJECTED`/`EXPIRED` normalize to terminal rejection while `TRANSIT`, `PENDING`, `CANCELLED`, `PART_TRADED` and `TRADED` establish only broker acknowledgement at the placement-response boundary.
- non-2xx HTTP responses and transport uncertainty remain `unknown_reconciling`; Nivedge does not infer whether an external side effect occurred and does not blindly retry.
- malformed provider payloads fail closed to ambiguity rather than being repaired by assumptions.
- caller-contract errors such as invalid timestamps or impossible HTTP status values remain programming errors and are rejected explicitly.
- this layer is pure: it performs no HTTP, reads no credentials and never creates fill evidence.
12. Journal computes execution reality delta from reconciled evidence.

## Provider submission transport plan
The provider encoder still does not authorize network activity. After an already safety-authorized, connection-bound command is encoded, a separate pure transport planner may construct only the reviewed server-side transport description.

The current reviewed transport policies are:
- Upstox V3: origin `https://api-hft.upstox.com`, path `/v3/order/place`, JSON, bearer-session auth shape and non-secret `Accept: application/json`;
- Zerodha Kite Connect: origin `https://api.kite.trade`, path `/orders/regular`, form encoding, Kite session auth shape and non-secret `X-Kite-Version: 3`;
- DhanHQ V2: origin `https://api.dhan.co`, path `/v2/orders`, JSON and Dhan session auth shape.

The planner:
- regenerates the provider request internally from the durable command plus explicit encoding context instead of accepting an arbitrary caller-supplied body;
- requires provider and exact `brokerConnectionId` agreement across command, encoding context and credential binding;
- carries only an opaque server-side `credentialBundleReference`, never a token, API secret or credential-bearing HTTP header;
- runtime-freezes the reviewed provider policy catalog;
- performs no `fetch`, Axios or other network call;
- sets `automaticRetryAllowed: false` and `retryDisposition: reconcile_before_resubmit`.

Local Nivedge idempotency identifies the logical submission and supports reconciliation. It is not evidence that a provider guarantees idempotent HTTP replay.

## Forbidden MVP behavior
- expert clicking “execute for subscriber”;
- automatic copying of an expert's order to users;
- blind retry after ambiguous broker timeout;
- credentials in client bundle/local storage;
- using one user's broker market data as a public redistributed feed.

Official source references:
- https://upstox.com/developer/api-documentation/authentication/
- https://upstox.com/developer/api-documentation
- https://upstox.com/developer/api-documentation/v3/place-order/
- https://upstox.com/developer/api-documentation/announcements/static-ip-apis/
- https://kite.trade/docs/connect/v3/
- https://kite.trade/docs/connect/v3/orders/
- https://kite.trade/forum/discussion/15350/notes-on-the-nse-circular-prescribing-operating-procedures-for-api-usage
- https://dhanhq.co/docs/v2/authentication/
- https://dhanhq.co/docs/v2/orders/

## Provider-side correlation and reconciliation lookup
Every future live submission must carry one Nivedge-generated provider-side correlation identity derived from the exact execution-intent ID, submission-attempt ID, broker-connection ID, provider code and durable idempotency reference.

The canonical format is 20 alphanumeric characters (`NV` plus 18 uppercase hexadecimal characters). The compact size intentionally fits the strictest reviewed provider tag limit while remaining deterministic and collision-resistant for Nivedge's use.

Provider mapping reviewed on 2026-09-30:
- Upstox: correlation is carried in the placement `tag`; when provider order ID is missing, reconciliation may query order history by that tag and must exact-match the returned tag.
- Zerodha Kite: correlation is carried in the placement `tag`; because the reviewed API exposes daily orderbook/order-history retrieval rather than a tag-specific lookup endpoint, missing-order-ID recovery retrieves the daily orderbook and exact-filters the Nivedge tag locally.
- DhanHQ: correlation is carried in `correlationId`; missing-order-ID recovery uses the documented direct correlation-ID lookup endpoint.

A known provider order ID always takes precedence for direct lookup. None of these plans permits automatic resubmission. A missing or ambiguous match remains `unknown_reconciling` or becomes explicit conflict evidence rather than guessing from instrument, quantity, price or nearby timestamps.
