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

These checks are generic domain invariants only. Provider/exchange-specific lot-size multiples, tick size, price bands, market state, entitlement, margin and other suitability/risk controls remain mandatory later pre-trade checks.

## Live execution flow
1. User opens eligible opportunity.
2. Nivedge creates server-side execution intent with immutable opportunity version.
3. Server maps canonical instrument to broker instrument.
4. Pre-trade validation: validity/freshness, market state, capability, duplicate intent, quantity/notional, price tolerance, margin estimate if available, risk acknowledgment.
5. UI displays complete order ticket and timestamped quote/reference context.
6. User explicitly confirms.
7. Server records confirmation evidence.
8. Adapter submits once with correlation/idempotency reference where supported.
9. Persist broker response immediately.
10. Webhook/polling reconciliation records actual fills.
11. Journal computes execution reality delta.

## Forbidden MVP behavior
- expert clicking “execute for subscriber”;
- automatic copying of an expert's order to users;
- blind retry after ambiguous broker timeout;
- credentials in client bundle/local storage;
- using one user's broker market data as a public redistributed feed.

Official source references:
- https://upstox.com/developer/api-documentation/authentication/
- https://upstox.com/developer/api-documentation
- https://kite.trade/docs/connect/v3/
- https://kite.trade/docs/connect/v3/orders/
- https://dhanhq.co/docs/v2/authentication/
- https://dhanhq.co/docs/v2/orders/
