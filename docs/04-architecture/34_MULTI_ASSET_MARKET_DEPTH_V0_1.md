# Multi-asset market depth v0.1

Status: development release architecture. Public crypto depth is live-provider data; Indian broker depth is connection-gated read-only data.

## Crypto public order book
NIVEDGE reads Kraken Spot's public `/0/public/Depth` endpoint with `count=5` for the selected reviewed crypto pair. No Kraken account, API key or API secret is required. The adapter validates the response envelope and each price/volume/timestamp tuple, keeps at most five bid and five ask levels, computes the best bid/ask spread, labels the venue, and returns `null` rather than fabricating an order book when the provider response is unavailable or malformed.

The isolated product rehearsal disables external Kraken traffic so browser diagnostics remain deterministic. The stable Cloudflare environment performs the public provider requests at runtime.

## Zerodha broker-connected depth
Kite Connect's full `GET /quote` snapshot returns LTP/OHLC/volume plus bid/ask market depth for the requested `exchange:tradingsymbol`. NIVEDGE exposes this only through the existing authenticated `broker-zerodha` Edge Function.

The flow:
1. Requires the approved NIVEDGE Development account and a recent TOTP-backed AAL2 proof.
2. Requires an active, non-revoked Zerodha read-only connection.
3. Reads the connection-bound encrypted broker credential through the existing restricted runtime.
4. Re-verifies the broker profile before the quote request.
5. Accepts only reviewed Kite exchange prefixes and a bounded safe tradingsymbol.
6. Calls only the fixed `https://api.kite.trade/quote` host with one encoded instrument.
7. Strictly normalizes the returned quote, OHLC and at most five bid/ask levels.
8. Returns the snapshot with `persistence: none` and `orderSubmission: disabled`.
9. On provider authentication failure, invalidates the stale local broker credential rather than retrying indefinitely.

## Execution boundary
Market depth is informational read access. This release does not add order placement, order modification, cancellation, GTT, holding sale, position conversion, or private crypto trading. Streaming WebSocket feeds remain a separate later phase because they require long-lived authenticated connections and provider-specific connection/subscription limits.
