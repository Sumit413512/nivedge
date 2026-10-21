# Development ingestion, automatic exits and portfolio acceptance

Date: 2026-10-21. Dedicated NIVEDGE Development only.

## Verified before release

- 93 local CI checks passed; re-run after final UI/documentation edits. The focused portfolio suite now has 32 ownership/codec/mark/accounting assertions.
- Portfolio rollback rehearsal: 20 assertions passed for owner isolation, access revocation/expiry, 200/201-plan and byte limits, snapshot contents and least privilege.
- Ingestion/exit rollback rehearsal: 150 scenario assertions plus four client/snapshot assertions passed. Covers long/short targets/stops, no trigger, missing bid/ask, stale/future data, revoked/expired rights, out-of-order arrivals and complete rollback after audit failure.
- Local HTTP: real saved fixture request preparation/opening and exact concurrent replays; unavailable then fresh portfolio marks; trusted target ingestion → automatic persisted close → closed API portfolio. The 50-unit example has entry 100.10, exit 119.76, gross P&L 983.00, charges 10.4965 and net P&L 972.5035.
- Local browser: approved-account portfolio, matching saved-detail navigation, target reason/accounting, phone/tablet layouts, corrected dark-preference contrast and no warnings/errors. These are explicitly synthetic fixtures, not live prices.

Optional harness wait flags coordinate fresh fixture quotes with asynchronous tooling. Entry retries occur only after explicit no-effect `fill_unavailable`, retaining the exact mutation identity. Product freshness limits stay unchanged. Raw assertion totals can include repeated header probes; those are not additional business scenarios.

## Release requirements

Verify exact-head CI/preview, preview route gating, merge, main CI and actual stable development deployment/health. Verify deployed privacy/owner scope and fixture ingestion → automatic database exit → portfolio/detail API/browser result and reload. Record exact commits/workflow evidence on the PR and external continuation handoff; this pre-release document alone does not establish those steps passed.

Globally revoke disposable sessions; remove fixture users, approvals, sources, quotes, fills, ledger, receipts and audits. Retain 14 migration receipts. Check anonymous/private-cache behavior and database advisors. Leaked-password protection remains a production Auth requirement; deleting fixtures does not fix it.

## Remaining scope

Real provider selection/entitlement, vendor adapter/credentials, continuous delivery, production activation and actual-market acceptance remain incomplete. No public ingestion or real provider approval is enabled. Source/publication integration, onboarding, broker/legal/runtime and final production acceptance remain separate. Gate 4 stays open; no whole-project percentage is implied.
