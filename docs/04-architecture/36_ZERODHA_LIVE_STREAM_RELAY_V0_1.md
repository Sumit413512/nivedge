# Zerodha live market stream relay v0.1

Reviewed: 2026-12-01. Scope: NIVEDGE Development read-only broker workspace.

## Security model
The browser never receives the Zerodha api_key, API secret or access token. A browser WebSocket connects directly to the existing broker-zerodha Supabase Edge Function and offers two subprotocols: nivedge-zerodha-v1 and jwt-<current Supabase access token>. Supabase documentation supports WebSocket authentication through a custom protocol because browsers cannot set arbitrary Authorization headers on WebSocket upgrades.

The Edge Function requires the exact stable Nivedge Origin, verifies the Supabase user and signed claims, requires a TOTP AMR proof from the last 10 minutes, checks the active broker connection, reads the connection-bound encrypted credential through the existing restricted broker runtime, decrypts it only server-side, re-verifies the Zerodha profile and re-reads the requested full quote before upgrading the browser stream.

## Provider connection
After verification the Edge Function opens wss://ws.kite.trade with the provider-required api_key and access_token query parameters. Those provider credentials exist only in the Edge Function process. Nivedge subscribes to exactly one provider-verified instrument token and immediately sets that token to full mode.

Kite full-mode binary frames are parsed according to the official v3 packet layout: packet count plus packet lengths, 184-byte full quote packets, OHLC, timestamps, open interest and ten market-depth entries (five bids and five offers). LTP, quote and index packet formats are also parsed. Currency price scaling uses the documented CDS divisor; reviewed non-currency exchanges use the normal price divisor.

Text order postbacks, broker messages and any other non-market-data text are intentionally not forwarded to the browser. Provider error text only causes a generic degraded status and stream closure.

## Connection-limit discipline
The browser stream is manual-start only and intentionally does not reconnect automatically. Zerodha documents up to 3000 instruments per WebSocket and up to three WebSocket connections per API key. This development relay uses one instrument per connection and avoids automatic retry loops that could amplify provider connection pressure.

## Runtime lifecycle
Supabase Edge Functions support incoming and outgoing WebSockets. The relay keeps an unresolved lifetime promise registered with EdgeRuntime.waitUntil until either side closes, following the current Supabase WebSocket guidance. The platform can still terminate long-lived functions at runtime limits, so the UI treats closure as degraded and requires an explicit restart/fresh-auth check.

## Execution boundary
This remains read-only market data. No order placement, modification, cancellation, GTT, holding sale, position conversion or private crypto execution endpoint is added. Live order submission remains disabled.
