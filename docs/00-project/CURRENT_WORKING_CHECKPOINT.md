# NIVEDGE Current Working Checkpoint

Date: 2026-10-18
Gate: 4 — Development Foundation
Primary focus: Options underlying selection and metric/provenance isolation
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Verified merged baseline

- Main commit: `bd0674a92eef45456bb1189b627ad3ad15f41bf6` (PR #154).
- [Main CI #485](https://github.com/Sumit413512/nivedge/actions/runs/39104853824) succeeded, including both Cloudflare workflow guards, full regressions, audits, TypeScript, production build and runtime smoke.
- [Cloudflare Development #83](https://github.com/Sumit413512/nivedge/actions/runs/39104853839) succeeded, including tooling audit, Worker build/deploy, stable route enablement and health verification.
- [PR #154 close-event cleanup](https://github.com/Sumit413512/nivedge/actions/runs/39104854002) succeeded using Wrangler `4.151.0`.
- A separate stable-site probe returned HTTP 200 and the expected `nivedge-web` JSON at `/healthz`. Homepage, `/options`, `/trader`, `/paper-trades` and `/security` returned HTTP 200 with the checked `DENY`/`nosniff` headers. This is route/health verification, not new interactive browser QA or production-launch acceptance.
- PR #145 already implemented explicit provider registry selection and single-read orchestration. Do not rebuild the chat-only design.
- PRs #146–#148 patched application dependencies and established permanent high/critical application dependency audit gates.
- PR #149 exact-pinned OpenNext `1.20.6` and Wrangler `4.151.0`; the committed application graph remained unchanged.

## Completed security batch — PR #152

The security batch is merged and verified on the exact main commit above.

The separately installed Cloudflare tools now receive their own fail-closed audit before preparation/build in CI, previews, development deployments and manual Cloudflare builds.

- Read exact tool versions from the reviewed `cloudflare:prepare` command.
- Copy the application manifest and committed lockfile into a temporary directory so resolution retains the application's exact dependency constraints.
- Remove lifecycle scripts from the temporary manifest.
- Resolve the combined application/tooling graph using lockfile-only installation with scripts disabled and all dependency types included.
- Verify that resolution actually locked the reviewed tool versions.
- Run the full graph vulnerability audit at the high/critical threshold.
- Reject command failures, timeouts, abnormal termination, invalid reports, missing vulnerability counts and any high/critical findings.
- Always remove the temporary graph; never edit the application manifest, lockfile or installed dependencies.
- Keep preview cleanup on the same reviewed Wrangler version; the older cleanup-only pin was corrected.
- Exercise success, vulnerability findings, malformed reports, resolver failures, timeouts, graph drift, cleanup and application-file preservation in deterministic tests.

The gate audits a newly resolved temporary graph. Tooling transitive dependencies remain unlocked between audit and the existing no-save preparation, so this does not claim reproducible or byte-identical tooling installations.

## Security-batch verification

All 83 local CI regression/guard checks passed. Final real tooling and full/production application audits passed with zero vulnerabilities. Exact PR-head CI and Cloudflare preview deployment/health also passed before merge.

Local Next.js compilation and TypeScript completed, but Windows denied a prerender output-directory creation. The canonical Linux CI production build and runtime smoke passed on both the exact PR head and merged main commit. Generated local build edits were discarded.

## Completed CI/handoff batch — PR #153

The missing development-workflow guard is now part of GitHub CI. README/status/index/roadmap point to the current verified checkpoint, and the older PR #105 implementation record is explicitly historical. Full PR/main CI, preview/development deployment, cleanup and stable health/route checks passed.

## Completed navigation batch — PR #154

PR #154 is merged and verified. All six quick actions focused their named sections at both 390 by 844 and 1440 by 900 on the deployed main build (12 destination checks). Tab from the paper section advanced to the following How We Check link rather than returning to the action bar. The browser warning/error log was empty. The actual browser reduced-motion preference was active during the tested walkthrough.

Live browser QA reproduced a keyboard-navigation defect: activating Paper Trade scrolls to the form while focus remains on the action-bar button. The next Tab focuses Paper positions in the action bar and scrolls the user back away from the form.

- Make the five section destinations programmatically focusable without adding them to the normal Tab order.
- Move focus to the selected destination without a second automatic scroll, then preserve the existing section-scroll offset.
- Respect the existing reduced-motion preference instead of forcing smooth scrolling.
- Preserve disabled paper controls, unavailable market data and all execution/persistence boundaries.

Full PR/main CI, preview/development deployment, cleanup, stable health/routes and direct keyboard regression checks passed. See [the regression procedure](../09-testing/10_TRADER_SECTION_NAVIGATION_QA.md).

## Current batch — underlying-bound Options display

Branch: `fix/options-underlying-isolation`

The Options UI previously cleared spot, expiry and rows when changing the selected underlying but retained the old snapshot's VIX, PCR, Max Pain, ATM IV, source and timestamp. A populated test-only NIFTY fixture reproduced the leak when selecting BANKNIFTY. The production feed remains disconnected, so this is a latent data-integrity repair, not activation of market data.

- Use a small pure workspace-selection module with type-only dependencies on the broader read model.
- An exact underlying match preserves the original snapshot and its reviewed metrics/provenance.
- An unmatched selection clears every snapshot value and source/timestamp, returns an empty chain and marks selected-chain market data unavailable.
- Preserve independent broker state and the source model; switching back recovers the unchanged matching snapshot.
- Reject unsupported or non-canonical selections. Do not fetch, retry, generate data or infer another provider.
- Reuse the disconnected snapshot constructor for the production empty model.
- Run behavioral regression tests for all six cross-underlying combinations, matching/restored snapshots, provenance clearing, broker-state preservation and invalid selections in local verification and CI.

The selector tests, existing Options UI checks and TypeScript pass locally. Full regression, exact-head CI, preview build/deployment/health and browser checks remain required before review readiness. Fixture values stay in test code only; no production values or provider configuration are added.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI schema/data/migration artifacts. Do not apply NIVEDGE M001 or any NIVEDGE DDL, modify PlaceAI data, or point NIVEDGE runtime/Auth/persistence at that project.

Paper Trades production routes remain at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected, isolated and safely rehearsed.

## Provider and market-data boundary

The merged provider registry requires exact reviewed provider identity and runtime environment selection. There is no default provider, implicit discovery, automatic fallback or retry loop.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free. Issue #7 gates an approved/licensed source, display/redistribution rights and real transport/credentials. Stop extending provider-routing abstractions until that external decision is made.

## External production dependencies

- Issue #16 — dedicated NIVEDGE Supabase/Auth project and non-production rehearsal.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the private repository plan.

These blockers must not be silently worked around in source code.

## Continuing boundaries and next work

Ads remain postponed. This batch does not enable real vendor transport, credentials, a populated production provider registry, broker submission, live trading, automatic paper execution, fabricated market values or production persistence.

After this gate passes all checks and deployment verification, return to useful independent trader-facing Options or Paper Trading functionality while keeping unresolved integrations disconnected.
