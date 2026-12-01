# Live market streaming gateway v0.2

Reviewed: 2026-12-01.

## Production shape
NIVEDGE uses a Cloudflare Durable Object per reviewed public crypto symbol. Browser clients connect only to the same-origin /api/market-stream WebSocket using the nivedge-market-v1 subprotocol. The root Worker validates method, same-origin Origin, subprotocol and a fixed symbol allowlist before routing to the Durable Object.

Each room opens at most one upstream connection to Kraken Spot WebSocket v2 (wss://ws.kraken.com/v2) and subscribes to ticker BBO updates plus book depth 10. The room fans normalized ticker and top-five depth messages out to connected NIVEDGE clients, so user count does not multiply upstream provider connections. A room is capped at 100 browser sockets, pings Kraken every 45 seconds, reconnects with bounded backoff and requests fresh snapshots on reconnect.

The browser never receives a Kraken credential because public channels need none. It receives only NIVEDGE bounded normalized JSON.

## Order-book integrity
Kraken includes CRC32 checksums on book snapshots and updates. NIVEDGE independently verifies those checksums before publishing live L2 depth.

The gateway preserves the original decimal lexemes for every book price and quantity before JSON deserialisation can remove trailing zeros. It applies every update in message order, removes zero-quantity levels, truncates the local book to the subscribed depth, then builds the checksum input from the top 10 asks sorted low-to-high followed by the top 10 bids sorted high-to-low. Decimal points and leading zeros are removed exactly as specified by Kraken before calculating the unsigned CRC32.

A valid live depth message is published to clients only with `integrity: "crc32-verified"`. A checksum mismatch or crossed local book clears the local depth state, marks the stream degraded and closes the provider socket so the normal reconnect path obtains a fresh snapshot. The browser refuses unverified live depth; the existing REST snapshot may remain visible only while live integrity is initializing.

Provider liveness is also fail-closed. The room records the last valid provider JSON message and treats the upstream as stale after 95 seconds without provider traffic. A stale stream is closed and reconnected rather than leaving an old market view labelled live.

## Broker streaming boundary
Zerodha and Upstox streaming are not connected directly from browser JavaScript. Zerodha streaming authenticates with broker API credentials; exposing that access token in a browser WebSocket URL would violate the encrypted-token boundary. Upstox V3 also requires authenticated authorization followed by binary Protobuf decoding. Those adapters belong behind the same server-side gateway model with a reviewed server-to-server credential handoff before activation.

Current provider facts reviewed on 2026-12-01: Zerodha WebSocket supports live market data with documented connection/subscription limits. Upstox Market Data Feed V3 is the current feed and uses binary Protobuf plus an authorized WebSocket URL, market-status snapshot and incremental ticks. Cloudflare recommends Durable Objects for coordinated long-lived WebSockets and allows Durable Objects to act as outbound WebSocket clients.

## Execution boundary
This gateway is market-data only. It contains no private Kraken WebSocket, add-order, modify, cancel, GTT, position conversion or broker order submission route. Existing live-order gates remain unchanged and disabled.
