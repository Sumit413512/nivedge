# Broker derivative filtered review report export

## Purpose

This checkpoint adds a non-restorable export for the currently visible, validated derivative paper-review set. It is deliberately separate from the full portable journal backup and from broker/account statements.

## Current serialized format

The current JSON/CSV report metadata format is **version 3**. Version 3 extends the embedded validated review-filter snapshot with exact derivative exchange, contract type and inclusive India-market closed-date scope. The report remains non-restorable and privacy-bounded.

## Backup vs report

- **Portable backup** remains full-journal, restorable and intended for browser-profile/device transfer.
- **Review report** is filtered, derived, non-restorable and intended for analysis or offline review.
- Active contract scope and review filters—including exchange, contract type and closed-date range—affect report rows and report summaries.
- Review filters never narrow backup/restore scope.

## Privacy boundary

Review-note bodies are intentionally excluded from both JSON and CSV reports. Reports contain only:

- whether an archived result has review notes;
- the review-note count.

Provider instrument tokens, exchange tokens, broker credentials, API keys, sessions and raw provider payloads are also excluded.

## Derived review fields

Reports include the validated simulated-review summary plus risk-normalized paper fields from the current implementation:

- intended entry and actual simulated entry;
- net simulated result;
- risk at simulated entry;
- net R and target R;
- absolute and direction-aware adverse entry deviation in verified ticks;
- aggregate average/best/worst R, paper profit factor and risk-at-entry totals.

## Accounting boundary

Every report carries:

`SIMULATED REVIEW ONLY — NOT BROKER STATEMENT / NOT ACCOUNT HISTORY`

and:

`REVIEW NOTE TEXT EXCLUDED — COUNTS ONLY`

The report is not restorable. It is not an audited return, broker statement, tax record, live margin record, PaRRVA evidence or Research performance claim.

## CSV safety

String cells beginning with spreadsheet formula prefixes (`=`, `+`, `-`, `@`) are prefixed with an apostrophe before standard CSV quoting. Numeric values remain numeric.

## Validation

Report construction:

- validates active filters through the shared review-filter parser, including NFO/BFO, CE/PE/FUT and inclusive Asia/Kolkata closed-date scope;
- revalidates candidate journal entries through the existing filter, analytics and risk-normalized boundaries;
- derives all summaries from the same filtered result set shown in Paper Trades;
- rejects malformed contract scope, invalid report time and tampered journal records;
- bounds serialized output to 2,000,000 UTF-8 bytes.

## Execution boundary

Report generation is browser-local and performs no market request, WebSocket action, Supabase write, broker request, order action, Research publication or automatic exit.

## Verification

Executable tests cover filtered JSON/CSV export, analytics and R-normalized consistency, review-note-body exclusion, provider-token omission, empty filtered reports, tampered-entry rejection, invalid filter/scope/time and output boundaries.
