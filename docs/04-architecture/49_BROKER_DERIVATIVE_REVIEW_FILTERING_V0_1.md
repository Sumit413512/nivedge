# Broker derivative review filtering v0.1

## Purpose

This checkpoint adds local review controls over the validated durable browser journal for closed simulated NFO/BFO positions. It improves inspection and learning workflows without changing the underlying journal, portable backup scope, broker state or Research publication identity.

## Supported review controls

Within the already selected broker-contract scope, users may filter by:

- free-text search across verified contract fields and review-note text;
- simulated outcome: win, loss or breakeven;
- direction: long or short;
- explicit exit reason: manual, stop reached or target reached;
- review-note state: reviewed or unreviewed;
- sort order: newest, oldest, best net scenario or worst net scenario.

Search is bounded to 120 Unicode code points. Invalid filter values fail closed.

## Scope boundary

The browser-contract URL scope is applied first. Review filters apply only inside that validated scope.

Analytics and the visible journal list use the filtered result set. The durable journal summary continues to describe the complete contract-scoped journal, and portable backup/restore remains full-scope across the browser journal regardless of review filters.

Review controls are local UI state. They do not rewrite archived records or create a new performance record.

## Validation

Every candidate entry is re-decoded through the durable journal parser before filtering. Invalid/tampered entries and duplicate journal identities fail closed.

Outcome filtering uses the same win/loss/breakeven classifier as the analytics model so counts and filtered views cannot disagree.

## Execution boundary

Filtering performs no market-data request, broker request, WebSocket action, Supabase write, order submission, order modification, cancellation, automatic exit or Research publication.

## Verification

Executable tests cover default chronology, outcome/direction/exit/note filters, combined filters, contract/note search, best/worst sorting, tampered-entry rejection, duplicate identity rejection and invalid filter rejection.
