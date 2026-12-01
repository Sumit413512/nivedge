# Broker derivative review scope filters v0.1

## Purpose

This checkpoint expands the existing local derivative paper-review filters with exact exchange, contract type and India-market closed-date scope. It narrows only the derived review surfaces; it does not rewrite or delete durable journal history.

## Exact scope fields

The filter accepts:

- exchange: all, NFO or BFO;
- contract type: all, CE, PE or FUT;
- closed-from date: optional YYYY-MM-DD;
- closed-to date: optional YYYY-MM-DD.

Exchange and contract type are matched against validated stored contract metadata. They are never inferred from free text or a URL.

## India-market date semantics

Closed-date filters use fixed **Asia/Kolkata (+05:30)** calendar boundaries.

- closed-from is inclusive at 00:00:00 India time;
- closed-to is inclusive through the selected India calendar day and is implemented as an exclusive next-day boundary;
- invalid calendar dates fail closed;
- an inverted from/to range fails closed.

India has no daylight-saving transition, so a fixed +05:30 day boundary is deterministic for this review model.

## Scope propagation

Contract scope is applied first. The expanded local review filter then narrows the same validated set used by:

- the visible archived-result list;
- simulated review analytics;
- risk-normalized review;
- plan-vs-exit review;
- filtered cohorts;
- privacy-bounded JSON/CSV review reports.

The report filter snapshot is serialized as report format version 3 so offline analysis retains the exact exchange/type/date scope used to derive the report.

## Non-mutation boundary

The filter does not modify:

- the durable browser journal;
- review notes;
- the contract-scoped journal summary;
- the full portable backup/restore payload.

Portable backup remains full-journal regardless of active local review filters.

## Execution boundary

Filtering performs no market request, WebSocket action, Supabase write, broker request, order action, automatic exit or Research publication. Live broker execution remains disabled.

## Verification

Executable tests cover NFO/BFO matching, CE/PE/FUT matching, combined scope filters, inclusive India-market day boundaries across a UTC date edge, invalid dates, inverted ranges, filtered report metadata, and the existing tamper/duplicate fail-closed behavior.
