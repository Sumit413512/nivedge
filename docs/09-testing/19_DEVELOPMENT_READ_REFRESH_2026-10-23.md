# Development paper screen synchronization

Date: 2026-10-23 (Asia/Kolkata). Development only.

## Story and implementation

An approved user can keep a paper detail or portfolio open while another authorized operation changes the database. Read-only background updates use the existing private APIs and database authorization. Automatic exits reach the screen without a manual reload. This adds no market-data producer, publication endpoint, credentials, migration or broker execution.

The coordinator allows one background read at a time, coalesces manual refresh, aborts after ten seconds, and retries transient errors with 15/30/60/120-second capped backoff. Success returns to fifteen-second updates. Hidden/offline pages pause and abort their background work; becoming active resumes promptly. Authorization/not-found/capacity failures stop automatic retry until an explicit refresh. Disposal removes timers/listeners and suppresses late work. Browser pause and timing behavior is covered deterministically; no browser network emulation is claimed.

Portfolio valuation ages against monotonic elapsed time anchored to the verified server timestamp, including conservative request duration. Local wall-clock changes cannot extend quote lifetime. Cached future quotes never become trusted merely because time passes. Quote marks expire independently of successful refetches. The displayed Updated timestamp remains the database snapshot time, not the local valuation tick. Failed/offline refresh makes current totals unknown while retaining clearly identified historical data; access denial clears the entire portfolio.

Saved-plan updates preserve unsaved journal/risk inputs and focus. Background responses cannot lower either trade or journal revision. New writes pause when synchronization is unavailable; uncertain writes retain their exact pending command and explicit retry. Background reads never retry mutations. Access denial clears detail, journal input and loaded history, including pagination retry state.

## Evidence before release

| Boundary | Evidence |
|---|---|
| Coordinator | 42 executable single-flight/timing/backoff/timeout/pause/resume/blocked/disposal assertions passed |
| Quote aging | 41 portfolio assertions passed, including exact 30-second cutoff and cached-future quarantine |
| Local regression | 94 local CI checks passed before the dependency update; the final rerun and release CI must pass |
| API/data | Real fixture request prepared through HTTP (23 assertions), opened with exact concurrent replay/domain parity, and closed by trusted synthetic target ingestion |
| Detail UI | Waiting → open → automatic target close appeared without reload; unsaved journal draft and focused field survived; no browser warnings/errors |
| Portfolio UI | Newly saved 25-unit fixture plan appeared without manual refresh |
| Revocation | Expiring only the marked fixture account's grant automatically removed detail/history and portfolio data |

The first local HTTP attempt timed out during cold server compilation before creating a record; the warmed-server rerun passed. A browser locator wait returned early despite the expected state arriving; the subsequent accessibility state verified the result. These were not counted as passing attempts on their own.

## Release acceptance and remaining scope

Exact-head CI/preview and route gating, merge, main CI, actual development deployment/health and deployed browser/API acceptance must be recorded on the PR and continuation handoff. Repeat the live-screen transition on the deployed application and verify local drafts survive. Revoke fixture sessions, remove disposable records/accounts/approval evidence and private inputs, then verify zero fixture data and the unchanged fourteen migration receipts. Do not count pending release steps as passed from this source document alone.

No new database schema/types or permissions are introduced. Real feed rights/provider credentials/adapter/continuous delivery remain gated under issue #7. Production Auth/onboarding, source/publication, broker/legal and operations acceptance remain separate. This development synchronization batch does not establish a whole-project completion percentage.

## Dependency security update

The initial PR CI correctly stopped at newly reported critical Next.js advisories. Next is now pinned to 16.4.2 with a matching lockfile. Both full and production-only dependency audits report zero vulnerabilities locally. The canonical Linux audit and Cloudflare production build remain release gates.

References: https://github.com/advisories/GHSA-2464-fhr4-w9xw and https://github.com/advisories/GHSA-673q-mjm6-r5xr.

The first patched-Next preview built and uploaded successfully but returned Worker exceptions at health and home routes. OpenNext 1.20.6 predates Next 16.4 support. The adapter is now pinned to 1.20.13, which includes the 1.20.12 support update: https://github.com/opennextjs/opennextjs-cloudflare/releases/tag/%40opennextjs%2Fcloudflare%401.20.12. The tooling audit and preview health probe remain mandatory; the failed preview is not release evidence.

The newer adapter introduces an upstream exact glob 10.3.3 dependency through @node-minify/core. The tooling audit rejected it (GHSA-5j98-mcp5-4vw2). A narrowly scoped override pins only that dependency to patched glob 10.5.0. The audit test verifies overrides reach the isolated graph, and full audit/build/runtime acceptance still must pass. Advisory: https://github.com/advisories/GHSA-5j98-mcp5-4vw2.
