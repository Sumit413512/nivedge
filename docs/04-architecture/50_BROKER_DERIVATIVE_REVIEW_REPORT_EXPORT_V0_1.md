# Broker derivative filtered review report export v0.1

## Purpose

This checkpoint adds a non-restorable analysis export for the currently visible validated derivative review set. It is deliberately separate from the full portable journal backup.

## Backup vs report

- **Portable backup** remains full-journal, restorable and intended for browser-profile/device transfer.
- **Review report** is filtered, non-restorable and intended for analysis, journaling or offline review.
- Active review filters affect report rows and report summary.
- Active review filters never narrow backup/restore scope.

## Formats

Users may export:

- JSON report with explicit format/version, generation time, scope, active filters, simulated analytics summary and validated review rows.
- CSV report with an accounting-boundary preamble, scope/filter metadata and one row per filtered archived simulation.

Reports include review-note text but intentionally omit provider instrument tokens, exchange tokens, broker credentials, API keys, sessions and raw provider payloads.

## Accounting boundary

Every report carries:

`SIMULATED REVIEW ONLY — NOT BROKER P&L / NOT ACCOUNT HISTORY`

The values are derived from validated archived paper simulations. They are not audited returns, broker statements, tax records, live margin records or Research performance claims.

## Validation

Report construction:

- validates active filters through the shared review-filter parser;
- revalidates all candidate journal entries through the existing filter/analytics boundaries;
- derives summary metrics from the same filtered result set shown in Paper Trades;
- rejects malformed contract scope, invalid time and tampered journal records;
- bounds serialized report output to 2,000,000 UTF-8 bytes.

## Execution boundary

Report generation is browser-local and performs no market request, WebSocket action, Supabase write, broker request, order action, Research publication or automatic exit.

## Verification

Executable tests cover filtered JSON/CSV export, summary consistency, long/short counts, review-note inclusion and CSV escaping, provider-token omission, empty filtered reports, tampered-entry rejection, invalid scope and invalid report time.
