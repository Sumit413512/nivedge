# Nivedge Issue Register

Last updated: 2026-12-01

| ID | GitHub issue | Severity | State | Summary |
|---|---:|---:|---|---|
| ISS-001 | #1 | High / Gate-blocking | CLOSED | Product purpose/primary user/JTBD supplied; Gate 0 passed and Gate 1 architecture committed. |
| ISS-002 | #2 | Medium / provider-specific | CLOSED / NOT PLANNED | Vercel-specific 403 blocker is superseded: Cloudflare is the verified development/preview path and production hosting acceptance is tracked by #7. Reopen only if Vercel is explicitly selected again. |
| ISS-003 | #3 | Medium | CLOSED | Reproducible npm lockfile committed; CI uses deterministic `npm ci`. |
| ISS-006 | #6 | High / Production-blocking | OPEN | SEBI operating model, platform regulatory status, performance-claim policy and execution agency require qualified legal/compliance sign-off. |
| ISS-007 | #7 | High / Production-blocking | OPEN | Production broker/API approval, licensed market-data entitlement and explicit production deployment/environment acceptance remain external dependencies. Cloudflare is the verified development/preview path; Vercel is optional unless re-selected. |
| ISS-008 | #8 | Medium / Supply-chain hardening | OPEN | Repository is currently public, `main` is unprotected and no ruleset exists. Enable GitHub-enforced PR/status/force-push/deletion controls; connected tooling lacks repository-admin permission to do this automatically. |
| ISS-016 | #16 | High / Production-blocking | OPEN | PlaceAI-associated Supabase remains forbidden. Dedicated NIVEDGE Development isolation, reviewed development migrations, local database recovery and failed-migration recovery are verified; production designation, production Auth/onboarding, hosted backup/restore and application-persistence acceptance remain open. |

## ISS-001 resolution
- Authoritative Nivedge product definition received 2026-09-04.
- Gate 0 rerun as PASS WITH OPEN legal/commercial decisions.
- Product vision, PRD, personas/JTBD, feature architecture, IA, compliance research, broker architecture, data model, auth/RLS/API plans and test strategy committed in `5c8e0093619a931e8c8a7478b91cfe9e12c26327`.

## ISS-002 closure
- Issue #2 was opened when live verification depended on a Vercel deployment that connected tooling could not inspect.
- Cloudflare Workers is now the verified PR-preview and stable development path, with build/deploy, health/privacy probes and isolated product-browser rehearsal evidence.
- Vercel is historical/optional rather than a current release dependency.
- Production deployment/environment approval remains open under issue #7, so closing #2 does not claim production acceptance.
- Issue #2 was closed as not planned on 2026-11-30 and should be reopened only if Vercel is explicitly selected again.

## ISS-003 resolution
- Lockfile v3 was generated from the pinned dependency graph and committed.
- One-time workflow write permission was removed.
- CI runs with read-only contents permission, Node 22, npm cache and `npm ci --ignore-scripts`.

## ISS-006 operating boundary until legal sign-off
- Actionable Indian-securities experts are restricted to appropriately registered/permitted persons/entities.
- No discretionary/expert-controlled trade execution.
- MVP live orders require explicit user confirmation.
- Broker-derived evidence is not labelled as PaRRVA/SEBI performance verification.

## ISS-007 current control
- Cloudflare Workers is the verified PR-preview and stable development hosting path. That evidence does not constitute production deployment acceptance.
- Vercel-specific access is historical/optional and is not a release dependency unless Vercel is explicitly selected later.
- Production broker/API rights, any required static-IP/algo approvals, server-side production credentials and licensed market-data display/redistribution rights remain external dependencies.
- Until those approvals exist, live broker submission and licensed-feed-dependent market claims stay disabled/fail closed.
- Cloudflare Development #203 verifies the current development Worker deployment, stable-route health, privacy/security boundaries and server-owned correlation header behavior only. Development performance, accessibility/reflow, browser-runtime-diagnostics and server runtime-log safety smokes are regression evidence and must not be used as production capacity/SLA, WCAG certification or production telemetry/log-retention acceptance.

## ISS-008 current control
- Fresh GitHub verification on 2026-11-30 reports repository visibility `public`, `main` protected=`false`, and zero repository rulesets.
- The older private-repository plan limitation is no longer the current blocker.
- The connected GitHub App installation does not have repository-administration permission, so it cannot enable/read the protected-branch administration endpoint required to finish this control.
- Until protection is enabled through GitHub administration, every mainline change retains deterministic CI, secret scanning, migration change control, domain/auth invariants, TypeScript, production build/runtime smoke, fail-closed maintenance regression, bounded development performance regression, edge-correlation regression, local database/failed-migration recovery contracts, applicable isolated browser rehearsal with accessibility/reflow, metadata-only browser runtime diagnostics and redaction-safe server runtime-log safety, and Cloudflare deployment gates.
- Issue #8 must remain open until GitHub-enforced PR/status checks, force-push/deletion blocking and minimal bypass policy are enabled and tested.

## ISS-016 current control
- PlaceAI-associated Supabase ref `cnpsvfpcxbrygynihlxs` remains forbidden for all NIVEDGE runtime, Auth, persistence and DDL; existing PlaceAI data must not be modified.
- Dedicated NIVEDGE Development `pnnnujpxugsuiqmcatcz` in `ap-south-1` is the isolated development environment. Reviewed development migrations, RLS/privilege rehearsals and controlled development Auth/paper/broker work have been performed there under the committed change-control rules.
- Runtime configuration still rejects the known PlaceAI project and CI requires that isolation invariant.
- Fail-closed maintenance/recovery write blocking is now verified in development/CI and at the Cloudflare Worker source boundary. This does not designate or validate a production Auth/persistence environment.
- Local recovery mechanics are now executable rather than documentation-only: PR #282 rebuilds the disposable NIVEDGE application schema from reviewed migrations and restores deterministic synthetic data with exact fingerprints; PR #283 proves an intentional failed migration receives no receipt/partial DDL and a clean reviewed reset restores the exact baseline. These local results do not prove hosted production backup/PITR or production recovery acceptance.
- The remaining blocker is no longer "find a dedicated development project". It is explicit production environment/designation, production Auth/onboarding, production migration/RLS/secret/recovery acceptance, production application-persistence verification and the separate legal/provider release gates.

## CI recovery evidence
- Prior head `5aa2339b3525777b1650b3c8340f9331ebcc78ef` failed CI #63 because the ERD test runner depended on a TypeScript compiler API no longer available in TypeScript 7.
- PR #15 repaired only the test harness; ERD production calculation semantics were not changed.
- PR CI #71 passed all checks.
- Merged implementation checkpoint `3ec438c29223254c5c611b9b0622b529fc0b38c6` passed main CI #72 and received successful Vercel Git deployment status.
- Account Security manager checkpoint `a7c0633ef32fc49853b199db8346e1d95e8f4b4e` passed main CI #79.
- Supabase project-isolation checkpoint `d19e3e3e966a31351ff7436776b9e6dc3efcd81b` passed PR CI #81, main CI #82 and Vercel Git deployment status.
- Next.js 16.3.6 security patch checkpoint `4962f91e35a64101b655495c4e3535880406cb0a` passed main CI #87.
- Coordinated Supabase dependency checkpoint `3359c5a6ac5b288afb04e83a7360cf792a462542` passed main CI #93.
- Dependency-coherence checkpoint `be322aeaf351dfcfab55f0c37d5ced897ebb3c3b` passed main CI #97.
- Supabase clean-origin checkpoint `09585553587fbfebd50cd41c1dba2e254e44e40a` passed main CI #99.
- Runtime security-header checkpoint `bf7726fe67ea243e70c1346a80bddda9c6c5b12d` passed main CI #101 and Vercel Git deployment status.
- Canonical site-origin checkpoint `75271dd7a7a8a3ac764537ed0fd56dcff6a635e4` passed main CI #105 and Vercel Git deployment status.
- Living security-policy checkpoint `1ccb0d0a458e4fdf192d174a3e0e75a22773600b` passed main CI #107 and Vercel Git deployment status.
- Executable AAL2/TOTP step-up boundary-test checkpoint `d1c56ddcb62db123c4d5bf561e65d5200af2776e` passed main CI #109 and Vercel Git deployment status.
- Broker missing-provider-order-ID reconciliation checkpoint `43a07d815f519a315a8eae5c7d2ab182e91d2a6c` passed main CI #111 and Vercel Git deployment status.
- Paper Follow runtime-validation checkpoint `03dbbcd34e096bd824b60a063801b9627e98e6fb` passed main CI #116, including executable non-finite-number and malformed-timestamp rejection tests, and Vercel Git deployment status.
- Canonical order-validation checkpoint `9307495edd316536c73f2c8ec12664fd42cd725a` passed main CI #120, including executable instrument, quantity and order-type pricing invariant tests, and Vercel Git deployment status.
- Execution-confirmation lifecycle checkpoint `3c699d99bb28d6e4ccad454bb81f227eabfc9bfe` passed main CI #124, including exact user/intent/draft-version confirmation, edit invalidation, expiry and single-use submission-consumption tests, and Vercel Git deployment status.
- Submission-attempt idempotency checkpoint `b341070c28e0601600baebf64f1daa7735a134af` passed main CI #128, including deterministic logical idempotency, one-way dispatch, authoritative rejection, timeout/restart ambiguity, no-blind-retry and reconciliation-without-provider-order-ID behavior, and Vercel Git deployment status.
- Reconciliation-application checkpoint `bded1396890e51215f25c38a41ae9bd71c7ce0be` passed main CI #133, including monotonic still-unknown checks, retained conflict evidence, normalized matched execution states, provider identity consistency and no retry reopening, and Vercel Git deployment status.
- Live-execution kill-control checkpoint `15d02b9763ecf642e84d1a75c86554962aedec9b` passed main CI #137, including global/provider/account/opportunity disable behavior, exact resource binding and broker-command permit enforcement, and Vercel Git deployment status.
- Pre-trade safety checkpoint `219d89fe4a5abe32adaf1c80c11e6a862f218aa2` passed main CI #141, including opportunity/broker/market/risk/margin policy behavior plus durable safety-authorized dispatch and reconciliation-proof retention. Vercel did not deploy this commit because the project hit its build-rate limit (`retry in 24 hours`); this is an external platform limit, not a failed Next.js build/runtime smoke check.
- Execution-intent expiry checkpoint `bf14f567ee3e260d66f4767f46c5eab75c7f99b7` passed main CI #145, including exact-cutoff expiry blocking, malformed intent-window rejection, no post-expiry durable dispatch and broker-command reconstruction rejection for forged/persisted post-expiry dispatch evidence. Vercel remained build-rate limited.
- Broker-connection freshness checkpoint `52a4c7b971d6dd42a1499934b66bedd1facaddb2` passed main CI #150, including missing/stale/future-dated sync evidence behavior, exact freshness cutoff, durable sync-proof retention and stale-proof rejection during broker-command reconstruction. Vercel remained build-rate limited.
- Provider-execution readiness checkpoint `c178615593c76c600bc23ad022ffe8bc2431fa2a` passed main CI #154, including live-access approval, server-side credential presence, dispatch-time static-IP registration/match evidence, provider/timestamp tamper rejection, durable proof retention and reconciliation preservation. Vercel remained build-rate limited.
- Provider-order compatibility checkpoint `841bcf6b28279feb9c79fb6e78b94f003e4376d0` passed main CI #190, including provider instrument provenance/freshness, exact provider segment/product/order/validity mappings, quantity-step/lot and tick-size checks, ambiguity fail-closed behavior and durable fourth-permit retention.
- Provider-order encoder checkpoint `99c0d7f106c5958784f9e853986047cbcee278b6` passed main CI #200, including exact reviewed Upstox V3/Zerodha regular/DhanHQ V2 payload shapes, explicit Dhan server context, provider/tamper rejection and market-order fail-closed behavior.
- Cloudflare stable-development checkpoint `fa72ae3eb695ca1b729bbc8fa61450a6acf0eaab` passed main CI #204 and Cloudflare Development #6. The stable `nivedge` script route is explicitly enabled, the account workers.dev namespace is resolved from Cloudflare API state, propagation-aware exact health verification passes, and `https://nivedge.jagtapsumit192005.workers.dev` was independently fetched successfully.
- Provider submission-normalization checkpoint `233ee2e86323011d53d95fe455dba46b7ddb1f92` passed main CI #211 and Cloudflare Development #8. Upstox/Zerodha trustworthy placement acknowledgements normalize to broker acknowledgement; Dhan `REJECTED`/`EXPIRED` normalize to rejection; malformed, non-2xx, transport-ambiguous and unexpected multi-order responses remain non-retry-safe `unknown_reconciling`. Stable workers.dev redeployment and `/healthz` verification passed.

## Gmail operations evidence
- `Nivedge` Gmail label exists and contains the matching project notification found during audit.
- No messages were archived, deleted, forwarded, drafted or sent by the build process.

- Broker-connection-bound execution checkpoint `ff61d0cd00ca231828efb6a3011644a5196bb58f` passed main CI #215 and Cloudflare Development #10. Submission commands and reconciliation requests now embed the exact durable `brokerConnectionId`; the execution adapter no longer accepts a separate connection argument, removing a resource-confusion path while preserving all live-order external blockers.

- Provider submission transport-plan checkpoint `fa8d384b01845c0f37ae7a5ca8b6e45fe3771ad8` passed main CI #219 and Cloudflare Development #12. Reviewed Upstox/Zerodha/Dhan transport destinations and auth shapes are now represented without secret values or HTTP execution; credential references remain exact-connection-bound and automatic retry remains prohibited.

- Provider-correlation/reconciliation checkpoint `6f383487c28f0d9b960017d3346a2622bc800a22` passed main CI #229 and Cloudflare Development #14. The exact logical submission now derives one compact provider-side correlation identity; Upstox/Zerodha tags and Dhan correlation IDs use it, and ambiguous-response recovery plans are provider-bound with direct order-ID or exact correlation/tag lookup. No provider HTTP execution, credentials, automatic resubmission, database/Supabase mutation or PlaceAI change was enabled.

- Provider reconciliation-normalization checkpoint `69d60d299ac13c6ba3676100b2bea706e655f7a4` passed PR CI #232 and Cloudflare Preview #76 before merge. The exact merged tree adds fail-closed Upstox/Zerodha/Dhan reconciliation response normalization with provider/order/correlation binding, original-quantity and fill-aware state evidence, duplicate/identity/conflict detection, and still-unknown handling for malformed/non-2xx/transport/future states. After merge, the stable Cloudflare development `/healthz` endpoint was independently re-verified healthy. No provider HTTP execution, credentials, automatic resubmission, Supabase/database mutation or PlaceAI change was enabled.
