# Durable development paper positions, fills and P&L ledger

The dedicated development workspace supports draft → awaiting market data → active → completed, with cancellation/expiry before entry and an independent append-only journal. Opening requires positive, direction-correct stop/target levels; closing is an explicit manual simulation action. Existing domain codecs, detail projection, command planners and accounting calculators remain authoritative validation on application reads. No broker operation occurs.

## Trusted quote boundary

`private.development_paper_quotes` holds immutable owner/request/phase/instrument-bound quote observations, provenance, approval expiry and versioned simulated-friction assumptions. Browser, anonymous, authenticated and service-role clients receive no direct table grants. No ingestion API, privileged application key or real provider/feed is enabled by this release. A reviewed ingestion integration remains required for real observations.

The database selects the newest matching approved observation. It rejects missing, stale (>30 seconds), future, expired-approval, wrong-owner, wrong-request, wrong-phase or wrong-instrument observations. Fixture observations additionally require one of two exact disposable test identities plus the current server-controlled fixture marker; they cannot serve normal development accounts. Test prices are not public market data.

Users submit intent and stop/target levels, never quote prices, quantity overrides, fill evidence, fees or P&L. Buy entry uses ask; sell entry uses bid. Manual exit uses the opposite side. Limit entries must be reached; adverse slippage is capped at the order limit. Stop/target levels must bound the actual simulated entry. There is no automatic stop/target trigger worker in this release.

## Atomicity and accounting

Migration `20261020181504_development_paper_positions.sql` adds a position snapshot, protected quote/fill/ledger tables and extends the existing constrained RPC. It retains fresh owner approval/capability checks, fixed empty search paths, mutation-before-request advisory locking, revision CAS, historical receipts and final audit insertion. Position/request transition, fill, P&L ledger entries, receipt and audit commit together. Journal writes preserve positions and use the independent journal revision. Historical receipts do not replace current UI state; the UI reloads after success.

Entry and exit each append one negative simulated-charge entry; closing appends gross realized P&L. The sum is net realized P&L. Slippage already affects fill price and must not be deducted a second time. This is a simulated P&L ledger, not a cash wallet, settlement ledger or broker/statutory fee claim. Open positions show no invented mark-to-market value when a fresh mark is absent. The immutable fill evidence retains observed/effective prices, charge assumptions and provenance.

Calculation uses finite bounded inputs and double-precision arithmetic in the same operation order as the existing TypeScript calculators. Evidence and aggregate codecs revalidate the returned results; HTTP acceptance compares database output with the existing open/close planners and friction/accounting calculators. Amounts retain calculation precision in storage and round only for display.

## Remaining work

Reviewed licensed quote ingestion/provider integration, automatic stop/target execution, fresh marks and portfolio totals, source/publication and paper-creation integration, onboarding and production acceptance remain separate work. This development migration does not approve production promotion, market-data rights or live execution.
