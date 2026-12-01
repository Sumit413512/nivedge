# Zerodha read-only control plane v0.2

Status: development deployment foundation with explicit connection lifecycle. Live order submission is not part of this control plane.

## Purpose
Mount NIVEDGE's promoted broker authorization-state and encrypted-credential boundaries into an end-to-end Zerodha Kite Connect v3 read-only workflow, including safe disconnect, provider revocation retry and session-expiry recovery.

## Connection flow
1. An approved NIVEDGE Development account signs in and reaches fresh AAL2 with TOTP.
2. The Cloudflare application POSTs the verified Supabase access token server-to-server to the `broker-zerodha` Edge Function.
3. The Edge Function independently verifies Supabase user + signed claims and asks the existing restricted broker runtime to persist only a SHA-256 digest of a random five-minute login state.
4. The browser is redirected to Zerodha's official hosted login page. NIVEDGE never receives the broker password or Zerodha TOTP.
5. Zerodha returns a one-time `request_token` plus NIVEDGE's opaque state to the Edge Function callback.
6. The callback atomically consumes the state against the original live AAL2 Supabase session, exchanges the one-time token using the server-only API secret, and re-verifies the returned Zerodha profile.
7. The access token is AES-256-GCM encrypted with connection-bound additional authenticated data before the encrypted envelope is stored in the existing private broker tables.
8. On-demand portfolio refresh re-verifies fresh AAL2, decrypts the credential server-side, verifies the broker profile, then reads only `GET /portfolio/holdings` and `GET /portfolio/positions`.
9. Portfolio responses are returned with no-store semantics and are not persisted into paper-trading records.

## Disconnect and revocation flow
1. Disconnect requires a recent TOTP-backed AAL2 session.
2. NIVEDGE reads the encrypted credential only inside the trusted Edge Function and verifies it belongs to the current owner/connection.
3. Local broker read access and capture approval are disabled before the provider network call.
4. The Edge Function calls Zerodha's documented `DELETE /session/token` endpoint using the server-only API key and access token.
5. A confirmed provider logout, or a provider response that proves the token is already invalid, causes the encrypted credential to be deleted locally.
6. A timeout, rate limit or provider 5xx does not pretend revocation succeeded. The connection stays disabled and the encrypted credential remains only in a revocation-pending state for a later retry.
7. A new Zerodha connection and all portfolio reads are blocked while any revocation-pending credential exists.
8. If the stored token has already reached its documented expiry, NIVEDGE removes the local credential without making an unnecessary provider call.
9. If Zerodha returns an authentication failure during a portfolio read, NIVEDGE treats the API session as invalid and removes the local credential instead of repeatedly presenting a stale connected state.

## Fresh broker reauthentication
Broker connect, disconnect and portfolio refresh use the existing signed step-up policy and require the latest signed authentication method to include TOTP no more than 600 seconds old. A session may remain `aal2` after that freshness window, so AAL2 alone is not a broker-action readiness signal.

The broker workspace derives a `freshTotp` readiness value from verified Supabase claims on the server. When the proof is stale, sensitive broker controls fail closed and link to an explicit broker reauthentication mode. That mode can challenge an already-verified TOTP factor even while the session remains AAL2; successful Supabase MFA verification refreshes the browser session before returning to the broker workspace. The Edge Function independently rechecks signed AMR freshness, so the UI signal is advisory and never replaces server authorization.

## Connection states
- `not_connected`: no active read credential.
- `connected`: active encrypted credential plus active approval and unexpired provider session.
- `expired`: local connection exists but the access/approval lifetime is no longer usable; reconnect cleans it before issuing a new login state.
- `revocation_pending`: NIVEDGE reads are already blocked, but provider logout has not yet been confirmed.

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
- Connect, disconnect, revocation retry and portfolio reads require a recent TOTP-backed AAL2 session.
- API secret and access token are server-only.
- Stored access tokens use non-extractable AES-GCM keys and connection-bound AAD.
- Provider logout failure never re-enables NIVEDGE broker reads.
- New broker login is blocked while provider revocation is unresolved.
- No background portfolio polling.
- No order, GTT, position-conversion, holding-sale or execution endpoint exists in this function.
- Portfolio data is not used as a paper-trading market-data source.

## Activation boundary
The Edge Function and web workspace can be deployed before provider credentials exist. In that state the live UI reports `Configuration required` and does not expose an actionable broker login. This is an intentional fail-closed deployment state, not a simulated connection.
