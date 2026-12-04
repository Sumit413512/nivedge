# NIVEDGE Development Tracker

Last reviewed: 2026-12-05 IST
Source of truth: repository state, `docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md`, `docs/00-project/CURRENT_WORKING_CHECKPOINT.md`, GitHub pull requests/actions, and the dedicated NIVEDGE Development environment.
Current verified main: `d68099fbf76f191da525254ba96028fafc93b995` (merged PR #363; post-merge CI, Auth/browser, Cloudflare Development and product rehearsal green).

## 1. Executive development count

The master product rebuild roadmap has **15 stages**.

- **4 stages complete at the internal-development level**: Stages 1-4.
- **10 stages partially complete / actively being hardened**: Stages 5-14.
- **1 stage release-blocked**: Stage 15.
- **4 explicit production-blocking GitHub issues remain open**: #6, #7, #8, #16.
- **0 implementation pull requests remain unfinished from the prior queue**. PR #354 is superseded and closed; its intended behavior is merged through #363.

This count is deliberately conservative. A stage is not called complete merely because a route or component exists; its backend, safety boundaries, persistence, tests and required acceptance must also be present.

## 2. Current continuation point

### PR #361 — foreground browser price-alert notifications

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `1eafc1f344a2b2fa4c22efb492c90a7d094c6061`.

Final verified PR head: `d21b6cefcd48769a465a064d4ad6d8b24feb8a73`.

Green before merge:
- CI;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main` (`1eafc1f344a2b2fa4c22efb492c90a7d094c6061`):
- CI;
- Cloudflare Development;
- Isolated Product Browser Rehearsal.

The browser rehearsal originally exposed two environment-specific cases instead of being waived: an unsupported Notifications API and a runner-level denied permission despite an attempted Playwright grant. The final acceptance verifies the actual permission-aware UI state and retains the granted/default flows where the browser exposes them.

Delivered scope:
- explicit notification permission behavior;
- one notification when a loaded snapshot first satisfies an enabled alert;
- sustained-condition deduplication;
- re-arm after returning to waiting/disabled;
- outage-safe delivery state;
- cleanup when an alert is removed;
- no service worker, timer, server scheduler, provider poller, background-monitoring claim or order execution.

Next Stage 8 work is server/background evaluation architecture, delivery audit/rate limits, notification preferences and the remaining alert families. Do not rebuild foreground delivery.

### PR #363 — explicit preference planning defaults

Status: **MERGED AND POST-MERGE VERIFIED** on 2026-12-05 IST.

Merged main: `d68099fbf76f191da525254ba96028fafc93b995`.

Supersedes closed PR #354.

Delivered scope:
- protected Account Preferences exposes explicit launch links for downstream planning;
- saved quantity can explicitly prefill paper planning;
- saved alert direction can explicitly prefill the Watchlist alert builder;
- public receiving routes revalidate bounded query hints;
- precedence remains saved draft -> verified option lot size -> explicit preference quantity;
- risk-per-trade is not auto-applied without account-value and stop-distance context;
- no order, alert, paper position or broker authorization is created automatically.

Green before merge on the reconciled head:
- CI verify;
- customer Auth / OTP / Chromium lifecycle;
- Cloudflare Preview;
- Isolated Product Browser Rehearsal.

Green again on merged `main` (`d68099fbf76f191da525254ba96028fafc93b995`):
- CI verify;
- customer Auth lifecycle and Chromium preference-launch acceptance;
- Cloudflare Development health/privacy/WebSocket checks;
- database rebuild/restore and intentional failed-migration recovery;
- Isolated Product Browser Rehearsal.

Do not rebuild PR #354. Continue Stage 12 from the remaining notification/default-consumption and evidence gaps.

## 3. Roadmap status by stage

| Stage | Area | Status | Evidence / remaining boundary |
|---|---|---|---|
| 1 | Product shell, language, navigation | COMPLETE (internal) | Product shell/navigation and responsive foundation are established and continuously regression-tested. |
| 2 | Core trader workspace | COMPLETE (internal) | Trader workflow, market context, paper planning, research continuity and structured unavailable states are implemented. |
| 3 | Indian Options workspace | COMPLETE (internal) | Options workspace, chain semantics, metrics, contract identity, paper handoff and accessibility hardening are implemented; licensed production feed remains a separate Stage 15/external dependency. |
| 4 | Paper trading engine | COMPLETE (internal) | Durable development paper lifecycle, fills, positions, portfolio accounting, journal, audit/review analytics and recovery tests are present. |
| 5 | Broker connections | PARTIAL | Zerodha read-only/control-plane and connection lifecycle exist; production broker approval/credentials and provider rollout are external-gated under #7. |
| 6 | Live execution review flow | PARTIAL | Provider-neutral safety, intent, confirmation, submission/reconciliation and fail-closed domain contracts are extensive; production live transport/order submission is intentionally not activated. |
| 7 | Strategy and basket workspace | PARTIAL | Paper-only multi-leg Options Strategy Lab exists; broader basket execution/provider mapping remains. |
| 8 | Alerts and watchlists | PARTIAL / ACTIVE | Browser and account-backed watchlists/price alerts plus foreground permission-aware notification delivery are merged through #361. Server-side/background evaluation, delivery audit, rate limiting, setup/expiry/paper/broker-attention alert families and notification preferences remain. |
| 9 | Crypto workspace | PARTIAL | Spot/perpetual market surfaces and public market context exist; exchange-connection/live-trading production scope remains gated. |
| 10 | Forex workspace | PARTIAL | Pair-centric FX reference and paper-risk workspace exist; licensed event/provider and broker production scope remains. |
| 11 | Equity swing workspace | PARTIAL | NSE/BSE Equity Swing workspace exists; licensed corporate/event context and longer-horizon production monitoring remain. |
| 12 | Accounts, preferences, onboarding | PARTIAL | Account security, preference/onboarding foundation and explicit downstream paper/watchlist defaults are merged through #363; broader notification/default consumption and site-wide preference application remain. |
| 13 | Backend hardening and data platform | PARTIAL | Dedicated development isolation, RLS, recovery, maintenance, correlation, runtime diagnostics and security controls are substantial; production environment, observability/incident ownership, hosted recovery and some rate-limit activation remain. |
| 14 | Performance and mobile quality | PARTIAL / ADVANCED | Runtime/public-asset budgets, low-bandwidth chart behavior and mobile Trader improvements exist; remaining roadmap items should be closed only with explicit evidence rather than inferred from existing optimizations. |
| 15 | Release readiness | BLOCKED | Requires production environment acceptance plus legal, broker/data licensing, repository protection and final production-domain operational acceptance. |

## 4. Recently completed work that must not be redone

The current `main` includes the recent sequence:
- #299 live market charts and broker connectivity hub;
- #300-#302 Zerodha read-only control plane, connection lifecycle and fresh TOTP re-authentication;
- #303-#310 multi-asset markets, depth/stream gateway and stream hardening;
- #311-#343 broker workflow continuity, derivative paper planning/lifecycle/journal/review analytics and Zerodha Options paper/reference integration;
- #344-#352 FX reference, market overview, Strategy Lab, crypto perpetual context, browser watchlists, Forex pair workspace and Equity Swing workspace;
- #353 account-scoped planning preferences/onboarding;
- #355-#358 performance, low-bandwidth, asset-budget and mobile Trader improvements;
- #359 durable watchlist/price-alert storage rehearsal;
- #360 account-synced watchlists and price alerts;
- #361 permission-aware foreground browser alert delivery;
- #362 canonical NIVEDGE development tracker;
- #363 reconciled explicit preference planning defaults.

Use these merged features as foundations. Do not create duplicate pages, duplicate services or parallel persistence models unless an explicit migration/replacement plan exists.

## 5. Database / Supabase state

Approved development project:
- NIVEDGE Development: `pnnnujpxugsuiqmcatcz`, region `ap-south-1`.

Forbidden for NIVEDGE:
- PlaceAI-associated project: `cnpsvfpcxbrygynihlxs`.

The December 3 durable market-monitoring migration exists in source:
- `supabase/migrations/20261203194456_durable_market_monitoring.sql`.

Current hosted-inspection blocker:
- project metadata reports the NIVEDGE Development project as healthy;
- database inspection through the connected Supabase database tool currently fails with PostgreSQL `28P01` password authentication failure for the read-only connector user;
- therefore hosted application of/inspection for the December 3 market-monitoring migration must **not** be claimed complete.

Next database action: restore connector/database authentication, then inspect hosted migration receipts, tables, RLS/grants and advisors before any promotion statement.

## 6. Explicit production blockers

### #6 — Legal / SEBI operating model
Requires qualified Indian securities legal/compliance sign-off for the operating model, research/expert taxonomy, execution agency boundary, performance claims and mapped obligations.

### #7 — Broker, market-data and production deployment approval
Requires approved broker/API path, production credentials/terms, licensed/authorized market-data rights and explicit production hosting/environment acceptance.

### #8 — GitHub-enforced main protection
`main` is not protected by a repository ruleset. Required checks/review, force-push/deletion protection and least-privilege bypass must be configured with repository administration permission.

### #16 — Production NIVEDGE Auth/persistence acceptance
Dedicated development isolation is done. Remaining scope is explicit production Auth/persistence designation, production schema/RLS/secret handling, hosted backup/recovery and final production-domain acceptance.

## 7. Ordered continuation queue

1. **Restore NIVEDGE Development database connector access** and verify the hosted market-monitoring migration state before making any hosted-persistence claim.
2. **Finish Stage 8 internal alert platform** — bounded evaluator/event ingestion, deduplication, delivery audit, rate limits, notification preferences and the remaining alert families. Keep delivery channels permissioned and execution-independent.
3. **Close remaining internal Stage 12/13/14 evidence gaps** — broader preference consumption, operational observability/recovery evidence, and explicitly verified mobile/performance items.
4. **Prepare but do not fake Stage 15** — production release checklist, rollback/runbook, privacy/retention/support flows and launch evidence must remain blocked wherever external approvals or production resources are absent.
5. **External/admin closure** — #8 repository protection; #6 qualified legal sign-off; #7 licensed data/broker/hosting acceptance; #16 production Auth/persistence acceptance.

## 8. Rules for all future NIVEDGE work

- Read this tracker and `docs/00-project/CURRENT_WORKING_CHECKPOINT.md` before coding.
- Verify current `main`, open PRs and latest workflow results; do not rely on chat memory.
- Reuse existing modules and routes before creating new architecture.
- Keep NIVEDGE isolated from PlaceAI data/projects.
- Never fabricate market data, licensing, legal approval, production readiness or live-order capability.
- Merge only with the required code, browser and deployment checks green.
- After every meaningful merged slice, update this file with exact PR/SHA/evidence and the next continuation point.
