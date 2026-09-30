# Broker Adapter Foundation v0.1

Date: 2026-09-30
Gate: 4 — Development Foundation

## Purpose
Encode current provider constraints and a server-side adapter contract without adding broker credentials, HTTP implementations or live-order activation.

## Current provider evidence
### Upstox
- Standard OAuth 2.0 authorization-code flow; customer credential entry remains on Upstox.
- Static-IP enforcement applies to API order traffic under the April 1, 2026 regulatory rollout.
- Sandbox documentation currently supports order place/modify/cancel lifecycle testing.

### Zerodha Kite Connect
- Broker-hosted login returns a short-lived request token; server exchanges it using a checksum derived with the API secret.
- API secret/access token must not be exposed in client-side applications.
- Static IP is required for API-based order placement from April 1, 2026; read endpoints such as orderbook/positions are documented separately from that order-source constraint.
- Order placement returning an order ID is not proof of exchange execution; reconciliation/order history is required.
- Platform postbacks include a checksum derived with the API secret and must be verified.

### DhanHQ Partner
- Partner integration uses partner consent generation → broker-hosted browser login → consent consumption to obtain the user access token.
- Static IP is required for order placement/modification/cancellation; read order/trade access does not carry the same requirement in current docs.
- Orders can be looked up by external correlation ID.

### Submission transport evidence
- Upstox V3 placement uses `https://api-hft.upstox.com/v3/order/place`, JSON and bearer-session authentication.
- Zerodha regular-order placement uses `https://api.kite.trade/orders/regular`, Kite session authentication and `X-Kite-Version: 3`.
- DhanHQ V2 placement uses `https://api.dhan.co/v2/orders`, JSON and its session-token header shape.
- These are policy facts only; Nivedge still has no provider HTTP executor or production credential activation.

## Nivedge invariants
- Broker credentials are entered on broker-owned authentication surfaces.
- Provider/API secrets and user access tokens remain server-side and are not represented in UI projection types.
- Read evidence and live execution are distinct adapter interfaces.
- Live execution commands and reconciliation requests carry the exact durable broker connection identity; the execution adapter must not accept a second ambient connection argument.
- Provider transport planning is pure and non-executable: reviewed provider origins/auth shapes are bound to the exact command and an opaque server credential-bundle reference, while secret-bearing headers/tokens and HTTP execution remain outside the Gate 4 surface.
- A submission acknowledgment is not a fill.
- Ambiguous order submission becomes `unknown_reconciling`; blind retry is prohibited.
- Reconciliation accepts the original local submission identity/order snapshot plus exact broker connection identity and does not require a provider order ID, because the ID itself may be missing after a transport timeout.
- Reconciliation resolves explicitly to `matched`, `still_unknown` or `conflict`; only a matched result establishes provider-order association.
- Provider capabilities are explicit and must not be inferred from provider name alone.
- Static-IP/order/algo requirements are pre-trade deployment constraints, not UI decorations.
- Documentation availability does not mean Nivedge has broker partnership/production approval.

## Official sources reviewed
- https://upstox.com/developer/api-documentation/authentication/
- https://upstox.com/developer/api-documentation/announcements/algo-trading-circular/
- https://upstox.com/developer/api-documentation/sandbox/
- https://kite.trade/docs/connect/v3/user/
- https://kite.trade/docs/connect/v3/orders/
- https://kite.trade/docs/connect/v3/postbacks/
- https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/static-ip
- https://dhanhq.co/docs/v2/authentication/
- https://dhanhq.co/docs/v2/orders/
