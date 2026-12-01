# Zerodha read-only control plane v0.1

Status: development deployment foundation. Live order submission is not part of this control plane.

## Purpose
Mount NIVEDGE's already-promoted broker authorization-state and encrypted-credential boundaries into an end-to-end Zerodha Kite Connect v3 read-only workflow.

## Flow
1. An approved NIVEDGE Development account signs in and reaches fresh AAL2 with TOTP.
2. The Cloudflare application POSTs the verified Supabase access token server-to-server to the `broker-zerodha` Edge Function.
3. The Edge Function independently verifies Supabase user + signed claims and asks the existing restricted broker runtime to persist only a SHA-256 digest of a random five-minute login state.
4. The browser is redirected to Zerodha's official hosted login page. NIVEDGE never receives the broker password or Zerodha TOTP.
5. Zerodha returns a one-time `request_token` plus NIVEDGE's opaque state to the Edge Function callback.
6. The callback atomically consumes the state against the original live AAL2 Supabase session, exchanges the one-time token using the server-only API secret, and re-verifies the returned Zerodha profile.
7. The access token is AES-256-GCM encrypted with connection-bound additional authenticated data before the encrypted envelope is stored in the existing private broker tables.
8. On-demand portfolio refresh re-verifies fresh AAL2, decrypts the credential server-side, verifies the broker profile, then reads only `GET /portfolio/holdings` and `GET /portfolio/positions`.
9. Portfolio responses are returned with no-store semantics and are not persisted into paper-trading records.

## Required Edge Function secrets
The code intentionally fails closed until all are configured directly in the NIVEDGE Supabase project:
- `NIVEDGE_ZERODHA_API_KEY`
- `NIVEDGE_ZERODHA_API_SECRET`
- `NIVEDGE_BROKER_KEY_V1_HEX` (32 random bytes encoded as 64 hex characters)

Secret values must never be committed, pasted into chat, placed in browser environment variables or exposed by readiness responses.

## Provider callback
Register the exact callback URL returned by the deployed readiness endpoint for the Zerodha Kite Connect application. In NIVEDGE Development this is the Supabase Edge Function callback, not a browser route.

## Security boundaries
- Raw authorization state is never persisted; only its SHA-256 digest is stored.
- State is owner/session/provider bound and expires after five minutes.
- Connect and portfolio reads require a recent TOTP-backed AAL2 session.
- API secret and access token are server-only.
- Stored access tokens use non-extractable AES-GCM keys and connection-bound AAD.
- Prior Zerodha read connections are disabled when a new connection completes.
- No background portfolio polling.
- No order, GTT, position-conversion, holding-sale, or execution endpoint exists in this function.
- Portfolio data is not used as a paper-trading market-data source.

## Activation boundary
The Edge Function and web workspace can be deployed before provider credentials exist. In that state the live UI reports `Configuration required` and does not expose an actionable broker login. This is an intentional fail-closed deployment state, not a simulated connection.
