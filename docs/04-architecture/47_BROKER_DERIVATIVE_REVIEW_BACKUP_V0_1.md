# Broker derivative review journal portable backup v0.1

## Purpose

The durable browser review journal introduced after the derivative simulated-position lifecycle survives browser restarts but remains tied to one browser profile. This checkpoint adds an explicit, portable JSON backup/restore path without introducing broker execution, server sync, Research publication identity or silent cloud persistence.

## Backup boundary

- Backup is always full-scope: URL or instrument filters never create a partial backup.
- Format and version are explicit and validated before restore.
- Maximum backup size is 1,000,000 UTF-8 bytes.
- At most 100 validated archived derivative results are accepted.
- Every imported journal entry is re-decoded through the existing closed-position validator, so provider contract identity, tick alignment and result arithmetic remain fail-closed.
- Duplicate journal identities in one backup are rejected.
- Existing local results are never silently overwritten.

## Merge behavior

- A new validated position is added.
- An already-present validated position is treated as the same result only when its immutable closed-position snapshot matches.
- Review notes merge by note identity.
- The same note identity with different content is a hard conflict.
- The per-position 40-note limit remains enforced.
- Archive time uses the earlier valid archive timestamp when the same position was independently archived in two browser profiles.

## Security and execution boundary

The file is user-controlled input. Restore therefore treats every field as untrusted and performs strict structural and domain validation before one bounded localStorage write.

The backup contains simulated paper records and user-authored notes only. It contains no broker credential, API key, access token, WebSocket material, Supabase session, live order permission or broker account position.

No order submission, modification, cancellation, automatic stop/target execution or Research publication is enabled.

## Account sync

Owner-scoped server sync remains a separate future persistence task. It must use its own broker-derivative persistence model and must not reuse opportunityVersionId-backed Paper Trades. The current connected Supabase database migration credential is not used by this checkpoint.

## Verification

The executable backup test covers:

- versioned export;
- restore into an empty browser journal;
- idempotent restore replay;
- preservation and merging of independent review notes;
- conflicting note identity rejection;
- tampered closed-result rejection;
- duplicate journal identity rejection;
- malformed JSON and invalid timestamp inputs.
