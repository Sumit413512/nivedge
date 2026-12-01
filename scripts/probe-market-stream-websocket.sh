#!/usr/bin/env bash
set -euo pipefail

origin="${1:-}"
if [[ ! "$origin" =~ ^https://[^/]+$ ]]; then
  echo "Expected an exact https origin." >&2
  exit 2
fi

response="$(mktemp)"
cleanup() { rm -f "$response"; }
trap cleanup EXIT

key="dGhlIHNhbXBsZSBub25jZQ=="
set +e
curl --http1.1 --silent --show-error --include --no-buffer --max-time 4 \
  --header "Connection: Upgrade" \
  --header "Upgrade: websocket" \
  --header "Origin: $origin" \
  --header "Sec-WebSocket-Version: 13" \
  --header "Sec-WebSocket-Key: $key" \
  --header "Sec-WebSocket-Protocol: nivedge-market-v1" \
  "$origin/api/market-stream?symbol=BTCUSD" >"$response" 2>&1
curl_status=$?
set -e

if [[ "$curl_status" -ne 0 && "$curl_status" -ne 28 ]]; then
  cat "$response" >&2
  echo "WebSocket probe curl failed with status $curl_status." >&2
  exit 1
fi

if ! grep -Eiq '^HTTP/1\.[01] 101([[:space:]]|$)' "$response"; then
  cat "$response" >&2
  echo "Market-stream route did not complete a WebSocket 101 upgrade." >&2
  exit 1
fi

if ! grep -Eiq '^sec-websocket-protocol:[[:space:]]*nivedge-market-v1[[:space:]]*$' "$response"; then
  cat "$response" >&2
  echo "Market-stream route did not negotiate the reviewed Nivedge subprotocol." >&2
  exit 1
fi

if ! grep -Eiq '^x-nivedge-correlation-id:[[:space:]]*[0-9a-f-]{36}[[:space:]]*$' "$response"; then
  cat "$response" >&2
  echo "Market-stream upgrade did not preserve the server-owned correlation header." >&2
  exit 1
fi

echo "Live market WebSocket upgrade probe passed: Durable Object routing, same-origin gate, subprotocol negotiation and correlation are callable."
