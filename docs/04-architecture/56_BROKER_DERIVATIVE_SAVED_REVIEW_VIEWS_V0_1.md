# Broker derivative saved review views v0.1

## Purpose

This checkpoint lets a user save and reapply the structural derivative-review filters they use repeatedly. Saved views are browser-local convenience state; they are not journal records, account history or trading strategy objects.

## What is saved

A saved view stores:

- user-chosen local name;
- outcome;
- direction;
- exit reason;
- reviewed/unreviewed state;
- exchange;
- contract type;
- India-market closed-from / closed-to dates;
- review sort order.

The free-text search query is deliberately reset to empty before persistence. Search may contain phrases copied from private review notes, so saved views do not persist that text.

## Storage boundary

- localStorage namespace is separate from the derivative journal and portable journal backup;
- maximum 12 saved views;
- names are trimmed, control-character-free and bounded;
- every stored filter is revalidated through the shared derivative-review filter parser;
- malformed JSON, invalid records or duplicate identities fail closed;
- saved views are not included in portable backup/restore and are not account-synced.

## Identity / idempotency

A saved-view ID is bounded and validated. Replaying the same ID with the same normalized name and structural filter is idempotent. Reusing an ID with different content fails closed.

## UX boundary

Applying a saved view replaces the structural review filter and clears free-text search. It never changes the contract scope, journal contents, review notes or full-journal backup scope.

## Execution boundary

Saved-view persistence performs no market request, WebSocket action, Supabase write, broker request, order action, automatic exit or Research publication. Live broker execution remains disabled.

## Verification

Executable tests cover structural-filter persistence, free-text-query exclusion, idempotent creation, identity/name/filter/time validation, removal, malformed/corrupt storage, duplicate identity rejection and the 12-view capacity limit.
