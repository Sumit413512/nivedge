# Development positions/fills/accounting acceptance

## Implemented scope

Durable preparation, owner-scoped quote-driven simulated opening and manual closing; atomic position/fill/P&L ledger/receipt/audit writes; existing notes and history support waiting/open/completed states. The development interface retains explicit paper/no-broker labels, protected-data unavailable feedback, risk inputs and close keep/confirm controls.

## Verification before release

- 92 local CI checks passed; development API contracts increased to 85 assertions after the reviewed fifth migration, and history contracts to 45 assertions.
- 40 real rollback-only database assertions passed: anonymous/unapproved/direct-table denial, owner isolation, missing/stale/future/mismatched evidence, forged inputs, risk bounds, replay identity, active cancellation denial, journal/position consistency, long and short P&L, ledger conservation and rollback on final audit-key failure.
- 61 real local HTTP assertions passed across prepare/open/close phases (23/21/17). Five concurrent identical calls at each transition produced one applied result and four historical replays. Database fills match the existing TypeScript friction/open/close planners; net accounting subtracts recorded charges once.
- Independent session reads verified persisted state. Six assertions after full application process restart matched the complete closed aggregate and journal.
- Browser preparation, no-entry-quote feedback, entry, no-exit-quote feedback, keep/confirm close, completed history, accounting display and reload persistence passed with explicitly disposable fixtures. A transient authentication-required response cleared private details; account navigation and a fresh plan read recovered the persisted open position before close. No data loss occurred.
- Local 390px and 768px layouts had no horizontal page overflow; tablet view showed the accounting card. Browser warning/error logs were empty. Existing keyboard focus and labelled risk controls were retained.

Test example only: ask100 with adverse entry slippage10bps produces100.1; opposite-side exit bid110 with20bps produces109.78. Quantity50 yields gross484, entry simulated charges4.5025 and exit charges5.7445, so stored ledger net473.753 and displayed net₹473.75. These are fixture values, not real quotes or performance claims.

Release CI, immutable-preview gates, development deployment acceptance, repeated deployed HTTP checks, advisors and guarded fixture disposal are recorded in the pull request and continuation handoff when executed. Local evidence does not stand in for those release checks. The private fixture files and credentials must never be committed.
