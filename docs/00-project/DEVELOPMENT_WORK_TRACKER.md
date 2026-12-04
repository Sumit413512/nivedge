# NIVEDGE Development Work Tracker

Last updated: 2026-12-05 IST
Authoritative repository: `Sumit413512/nivedge`
Current verified development baseline at tracker creation: `main` includes merged PR #361 at `1eafc1f344a2b2fa4c22efb492c90a7d094c6061`.
Current implementation branch: `codex/reconcile-preference-planning-defaults`.

This file is the durable work-count and resume tracker. Future NIVEDGE development should read this file together with `CURRENT_WORKING_CHECKPOINT.md` before starting new work. Update this file after each material merge, blocker change, or release-gate change.

## Counting model

NIVEDGE uses the 15 product-rebuild stages in `docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md` as the top-level units. A stage is marked complete only when its intended development behavior is implemented and verified. Production entitlements, legal approvals, production credentials, production hosting and other external acceptance are not counted as completed engineering merely because internal contracts exist.

Current top-level count:

- Development-complete stages: **4 / 15**
- Active or partially complete stages: **10 / 15**
- Release-gated stage: **1 / 15**
- Explicit production-blocking GitHub issues: **4**
- Active feature reconciliation at this checkpoint: **1** — preference-planning defaults formerly in PR #354.

This count is intentionally conservative. It is a roadmap/workstream count, not a PR count.

## Stage register

| Stage | Status | Verified / already delivered | Remaining work |
| --- | --- | --- | --- |
| 1. Product shell, language and navigation | COMPLETE | Public shell, simplified navigation, market-oriented product language, responsive layout, product-shell regressions. | Ongoing polish only; do not reopen as a foundation task without a reproduced defect. |
| 2. Core trader workspace | COMPLETE | Trader workspace, instrument workflow, chart boundary, opportunity/setup surface, paper planning, Saved Ideas, research continuity, empty/unavailable states. | Ongoing product-quality iterations only. |
| 3. Indian Options workspace | COMPLETE IN DEVELOPMENT | Option-chain workspace, underlying selection, complete-chain metrics/contracts, provider-neutral option domain, paper-plan handoff, Zerodha development path, accessibility/keyboard work. | Licensed/approved production market data and production broker rights remain external under issue #7. |
| 4. Paper trading engine | COMPLETE IN DEVELOPMENT | Durable paper plans, journal, positions/fills, portfolio accounting, automatic exit evaluation, audit export, history/read models, owner isolation, recovery and browser acceptance. | Production persistence/operations acceptance remains under issue #16. |
| 5. Broker connections | PARTIAL / EXTERNAL-GATED | Broker capability models; Zerodha read-only/control-plane and development connection lifecycle; encrypted/restricted broker-storage foundations; Upstox/Zerodha/Dhan policy and encoding/reconciliation contracts. | Approved production broker partner/app path, production credentials, provider-specific production activation, additional brokers. |
| 6. Live execution review flow | PARTIAL / EXTERNAL-GATED | Canonical order validation, execution-intent lifecycle, TOTP/AAL2 step-up, pre-trade permits, kill controls, idempotent submission/reconciliation contracts, provider encoders and safety boundaries. | No production live transport or order submission until issue #6/#7 acceptance. |
| 7. Strategy and basket workspace | PARTIAL | Paper-only multi-leg Options Strategy Lab and strategy calculations. | Full basket paper lifecycle, complete multi-leg portfolio handling, and provider-specific live basket mapping when legally/technically approved. |
| 8. Alerts and watchlists | PARTIAL — ACTIVE | Browser-persistent watchlists/price alerts (#349), durable storage rehearsal (#359), verified-customer account sync (#360), deduplicated foreground browser alert delivery (#361). | Hosted development migration promotion/inspection, background evaluator/scheduler, delivery audit, notification preferences/channels, setup-state/expiry/paper stop-target/broker-attention alerts, rate-limit activation. |
| 9. Crypto workspace | PARTIAL | Public spot/perpetual workspace, crypto market data boundaries, market depth/stream gateway work, strict derivative safety boundaries. | Exchange account connections, broader instrument/product coverage and any approved live-execution path. |
| 10. Forex workspace | PARTIAL | Public FX reference desk and pair-centric paper risk workspace. | Licensed/current execution provider path, economic-event context when sourced, production broker/provider coverage. |
| 11. Equity swing workspace | PARTIAL | NSE/BSE Equity Swing workspace and reviewed chart/data boundaries. | Supported foreign equities, licensed corporate/event context, setup-aging and longer-horizon risk tracking depth. |
| 12. Accounts, preferences and onboarding | PARTIAL — ACTIVE | Customer Auth, account/security controls, TOTP/session hardening, preferences/onboarding foundation. | Reconcile and merge explicit preference-to-planner/watchlist defaults; later site-wide theme/timezone application where appropriate; notification preference integration. |
| 13. Backend hardening and data platform | PARTIAL | Dedicated NIVEDGE Development Supabase, strict isolation guards, RLS/migration rehearsals, recovery/failure-recovery, Cloudflare request correlation, runtime diagnostics/log-safety, performance/security gates. | Production Auth/persistence designation, hosted backup/restore acceptance, production observability/on-call ownership, active abuse/rate-limit configuration, provider production health controls. |
| 14. Performance and mobile trading quality | PARTIAL / NEAR-COMPLETE | Runtime performance budget, browser performance/mobile Trader smoke, public JS/CSS asset budgets, low-bandwidth external-chart loading, accessibility/reflow regression. | Only evidence-backed remaining items such as shortcuts, virtualization or caching/search improvements where profiling demonstrates a need. |
| 15. Release readiness | BLOCKED / NOT LAUNCH-ACCEPTED | Extensive development verification and rollback/recovery controls exist. | Legal/compliance sign-off, production broker/market-data approval, production environment acceptance, GitHub branch protection, production privacy/operations/incident/support acceptance. |

## Current implementation queue

### A. Foreground browser alert delivery — DONE

PR #361 is merged into `main` as `1eafc1f344a2b2fa4c22efb492c90a7d094c6061`.

Delivered:
- explicit browser notification permission UX;
- one notification per transition into a met alert condition;
- deduplication across reloads;
- re-arm after waiting/disabled state;
- outage-safe delivery state;
- cleanup when alerts are removed;
- browser-only and account-backed alert definitions;
- graceful unsupported/blocked browser behavior.

The feature remains foreground-only. No service worker, server scheduler, provider poller, notification vendor, background-monitoring claim or order execution was added.

### B. Preference planning defaults — ACTIVE RECONCILIATION

Old PR #354 had green CI/Cloudflare/browser checks on its original base but became non-mergeable after later work changed Trader/Watchlist code.

Current branch:
`codex/reconcile-preference-planning-defaults`

Reconciliation rule:
- preserve the latest `main` implementation from PRs #355–#361;
- reapply only the intended preference-default behavior;
- validate query hints again at the public route boundary;
- preserve precedence: saved draft -> verified option lot size -> explicit quantity default;
- alert direction is only an editable default;
- never auto-create an alert, paper draft, position, broker authorization or order.

After the replacement PR is green and merged, close superseded PR #354.

### C. Hosted durable monitoring migration — BLOCKED BY CONNECTOR DATABASE AUTH

Dedicated project:
- NIVEDGE Development: `pnnnujpxugsuiqmcatcz`, `ap-south-1`.

Project metadata reports `ACTIVE_HEALTHY`, but current Supabase database-tool access fails with:
`FATAL 28P01: password authentication failed for user "supabase_read_only_user"`.

Therefore do not claim the December 3 durable market-monitoring migration is hosted/promoted until:
1. database connector authentication is restored;
2. migration inventory is read successfully;
3. exact migration `20261203194456_durable_market_monitoring.sql` is applied only if absent and separately authorized by change-control evidence;
4. tables/types/RLS/grants are inspected;
5. security/performance issues are checked;
6. application account-sync behavior is re-verified against the hosted development environment.

Local/isolated migration and browser rehearsal evidence is valid development evidence but not hosted promotion evidence.

## Explicit production blockers

### Issue #6 — legal / SEBI operating model

Requires qualified Indian securities legal/compliance sign-off covering the operating model, registration/licensing matrix, research/ranking taxonomy, execution agency boundary, performance claims and associated obligations.

### Issue #7 — broker, market data and production deployment

Requires approved production broker/API path, market-data entitlement/display/redistribution rights, production credentials/environment and explicit production hosting acceptance.

### Issue #8 — GitHub protected `main`

Repository currently lacks GitHub-enforced branch protection/rulesets. This requires repository administration permission and must be verified after enabling required PR/check rules.

### Issue #16 — production NIVEDGE Auth/persistence

Dedicated development isolation is solved. Remaining blocker is explicit production environment designation, production migrations/RLS/secrets, hosted backup/recovery/rollback and production application-persistence acceptance.

## Work discipline / resume rules

1. Start every future NIVEDGE continuation by reading this tracker and `CURRENT_WORKING_CHECKPOINT.md`.
2. Inspect the actual repository/PR/workflow state before relying on old chat context.
3. Do not mark work complete because code exists; require its applicable CI/build/browser/deployment evidence.
4. Do not represent development evidence as production acceptance.
5. Preserve PlaceAI/NIVEDGE database isolation. The PlaceAI-associated Supabase project remains forbidden for NIVEDGE work.
6. Update the stage register, current queue and exact merged-main SHA after each material merge.
7. Keep external approvals and engineering work separate so the remaining-work count stays meaningful.
