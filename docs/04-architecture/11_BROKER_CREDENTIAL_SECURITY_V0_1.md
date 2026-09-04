# Broker Credential Security Architecture v0.1

## Classification
Broker OAuth/access/refresh tokens and provider application secrets are C4 secrets. They are never public expert/trader data and never stored in browser-readable tables, logs, analytics or Git.

## Browser boundary
The browser receives only connection identifiers, provider name, masked account metadata, granted capability summary, token/reconnect status and provider-hosted authorization URLs/state as required. It never receives stored broker refresh credentials from Nivedge.

## Server boundary
OAuth callback/token exchange and refresh occur in server-controlled code. Provider application secrets exist only in approved production/preview secret systems.

## Persistence strategy
Exact token persistence depends on selected broker token lifetimes/refresh models and must be finalized per provider before production. If durable tokens are required:
- store only in a non-client-exposed server namespace/table;
- encrypt token material before persistence using versioned key management outside the row data;
- store provider, connection owner reference, ciphertext, key version, scopes/capabilities, issued/expiry/revocation timestamps; not plaintext;
- rotate/revoke on disconnect, compromise or provider requirement;
- restrict access to the connector server path, not general admin UI.

Do not assume Supabase Vault or any other mechanism merely because it exists; select the credential store/encryption design after broker capability and operational review.

## Provider app secrets
Provider client secrets/signing secrets are deployment secrets, not database records unless a future key-management design explicitly requires it.

## Logs and errors
Redact authorization headers, query parameters containing credentials, OAuth codes, tokens and raw provider callback payloads that contain secrets. Security logging records token lifecycle event type/connection/provider without token content.

## Account linking
OAuth/state parameters are single-use/short-lived and bound to the initiating authenticated user/session. Callback validates state and expected provider before linking.

## Revocation
Disconnect means revoke provider token where supported, erase/cryptographically render unusable stored credentials according to retention/security rules, and mark the connection disabled. Historical broker evidence remains governed by its separate retention/provenance policy.

## Production gate
No real broker credential is stored until the provider-specific threat model, scopes, token lifetime, refresh, revocation, webhook signature and secret-rotation paths are documented and tested.