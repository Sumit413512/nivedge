# Development saved-paper workspace

The development account now links to `/development/paper`. Approved accounts with a current paper capability can browse their own saved plans, load older pages, review the immutable setup, append journal notes and confirm draft cancellation. An ended draft can be marked expired. This does not activate production Paper Trades, market data, simulated fills or broker execution.

## Data and access

Migration `20261020124737_development_paper_history.sql` adds an owner/created-time/request index and a bounded history RPC. The private routine checks current approval and capability before reading; its public wrapper is an authenticated SECURITY INVOKER. No table grants were added. Keyset pagination preserves six fractional timestamp digits, uses UUID ordering for ties and returns at most 20 summaries through the API. Cursor input and returned owner, ordering, boundaries and summaries are validated. The history API retains the existing exact development gate and private/no-store responses.

The workspace reuses the existing paper-detail projection. Mutations retain their original identity after uncertain network/server results, prevent overlapping changes and reload current state after a successful receipt, which may be historical. Notes remain append-only. No client submits arbitrary saved state or owner identity.

## Verification

- 92 local CI checks passed, including 39 history assertions, existing detail projection and migration drift checks.
- 14 rollback-only assertions passed against the dedicated NIVEDGE Development database: timestamp ties, microsecond cursor precision, bounded pages, no duplicates, zero UUID cursors and owner/approval/anonymous denial.
- 41 real local HTTP assertions passed with disposable accounts, including 20/3 pagination, a concurrent insertion above the cursor boundary, refresh, account isolation, invalid queries, private caching and server-rendered page access.
- Browser verification passed sign-in/navigation, empty state, 24 loaded plans, selecting a plan, saving a literal note containing HTML-like characters and emoji, cancellation confirmation/keep/cancel, persisted cancelled status and retained journal. Pending controls disable during writes. Phone (390px), tablet (768px) and desktop (1440px) layouts were inspected; phone/tablet have no horizontal page overflow. Keyboard focus reaches the labelled note controls.

The responsive history list is bounded in height so the selected plan remains reachable after many pages. Empty journal wording distinguishes available storage from unavailable storage. Browser network-failure injection was not performed; retry identity is implemented explicitly and the existing durable API replay/concurrency suite remains the backend evidence.

Release CI, preview gating, stable deployment acceptance and fixture cleanup are recorded in the continuation handoff after they run. This document does not claim that pending release work has passed.
