# Broker derivative saved review-view backup v0.1

## Purpose

This checkpoint makes browser-local saved derivative review views portable between browser profiles/devices without mixing them into the derivative journal backup or account history.

## Data boundary

The saved-view backup contains only:

- saved-view identity;
- user-chosen saved-view name;
- validated structural derivative-review filters;
- saved-view creation timestamp.

Free-text review search is structurally reset to empty before a saved view can exist, so review-note phrases are not exported. The file contains no journal entries, review-note text, provider instrument/exchange tokens, broker credentials, API keys, sessions, account history, live orders or Research records.

## Format and limits

- explicit format: `nivedge-broker-derivative-review-presets-backup`;
- version 1;
- maximum file size 128,000 UTF-8 bytes;
- maximum 12 saved views, matching the browser saved-view capacity;
- every imported record is revalidated through the existing saved-view parser.

## Restore behavior

Restore merges by saved-view identity.

- New valid identities are added.
- Exact matching identities are idempotent and unchanged.
- Reusing an identity with different name/filter/timestamp fails closed.
- Duplicate identities in the backup fail closed.
- Capacity overflow fails closed.
- Validation and conflict checks complete before the single localStorage replacement write, so a rejected restore does not partially overwrite existing saved views.

## Separation from journal backup

Saved-view backup and derivative journal backup are intentionally different files. Restoring saved views cannot create, alter or delete simulated positions, review notes, journal entries or their full-journal portable backup.

## Execution boundary

Saved-view export/restore is browser-local. It performs no market-data request, WebSocket action, Supabase write, broker request, order submission/modification/cancellation, automatic exit or Research publication. Live broker execution remains disabled.

## Verification

Executable tests cover structural-filter-only export, free-text-query exclusion, provider-token/note-text omission, empty-device restore, idempotent replay, preservation of independent local views, conflicting identity rejection with atomic storage preservation, malformed/query-leaking/duplicate backup rejection, byte limits, invalid export time and capacity overflow.
