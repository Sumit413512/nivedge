# Live market streaming gateway v0.1

Reviewed: 2026-12-01.

## Production shape
NIVEDGE uses a Cloudflare Durable Object per reviewed public crypto symbol. Browser clients connect only to the same-origin /api/market-stream WebSocket using the nivedge-market-v1 subprotocol. The root Worker validates method, same-origin Origin, subprotocol and a fixed symbol allowlist before routing to the Durable Object.

Each room opens at most one upstream connection to Kraken Spot WebSocket v2 (wss://ws.kraken.com/v2) and subscribes to ticker BBO updates plus book depth 10. The room fans normalized ticker and top-five depth messages out to connected NIVEDGE clients, so user count does not multiply upstream provider connections. A room is capped at 100 browser sockets, pings Kraken every 45 seconds, reconnects with bounded backoff and requests fresh snapshots on reconnect.

The browser never receives a Kraken credential because public channels need none. It receives only NIVEDGE bounded normalized JSON.

## Order-book integrity
Kraken includes CRC32 checksums on book snapshots and updates. This first gateway requires the checksum field, applies updates in message order, truncates local state to the subscribed depth, removes zero-quantity levels and fails closed on a crossed local book. It does not claim independent CRC32 verification yet; lexical-decimal checksum verification remains a separate hardening step.

## Broker streaming boundary
Zerodha and Upstox streaming are not connected directly from browser JavaScript. Zerodha streaming authenticates with broker API credentials; exposing that access token in a browser WebSocket URL would violate the encrypted-token boundary. Upstox V3 also requires authenticated authorization followed by binary Protobuf decoding. Those adapters belong behind the same server-side gateway model with a reviewed server-to-server credential handoff before activation.

Current provider facts reviewed on 2026-12-01: Zerodha WebSocket supports live market data with documented connection/subscription limits. Upstox Market Data Feed V3 is the current feed and uses binary Protobuf plus an authorized WebSocket URL, market-status snapshot and incremental ticks. Cloudflare recommends Durable Objects for coordinated long-lived WebSockets and allows Durable Objects to act as outbound WebSocket clients.

## Execution boundary
This gateway is market-data only. It contains no private Kraken WebSocket, add-order, modify, cancel, GTT, position conversion or broker order submission route. Existing live-order gates remain unchanged and disabled.
