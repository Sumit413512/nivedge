# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: Cloudflare build-tooling security patch  
Project separation: NIVEDGE only; PlaceAI resources are forbidden.

## Latest merged baseline

- Main includes the India-first trader/Options UX and the current Paper Trading foundation.
- Paper Trading remains simulation-only and fail closed for unresolved production persistence/runtime dependencies.
- PR #137 established the provider-neutral Indian Option Chain observation/freshness foundation.
- PR #141 added explicit complete-chain evidence and completeness-bound PCR/Max Pain.
- PR #142 added the atomic provider-neutral observation + nullable completeness-evidence read boundary.
- PR #143 added reviewed/versioned provider capability metadata.
- PR #144 added reviewed provider registration/activation, rights/compliance provenance and runtime-environment gating.
- PR #145 merged as `dc225274aabe1e91f270a27f088954c690fc1b3a` and added the explicit provider registry/read-orchestration boundary. Provider integration is intentionally stopped at issue #7; there is no real vendor, transport, credential, retry/failover path or populated production registry.
- PR #146 merged as `8c5e6f377dcaa8510616156e452daddde0b1e19d` and patched Next.js from 16.3.6 to 16.3.8 while remaining on the existing 16.3.x line.
- PR #147 merged as `1c8b13d800b29a3a7feb2c5428937c6b8189129f` and refreshed only vulnerable transitive application lock entries for Sharp and source-map-js.
- PR #148 merged as `0d78864815581e42f47dc31b045ac99297305c76` and made high/critical full-graph and production dependency audits permanent CI gates.
- Main CI #473 passed for `0d78864815581e42f47dc31b045ac99297305c76`, including the permanent audit gate, complete regression suite, TypeScript, production build and runtime smoke.
- Cloudflare Development #79 passed for the same exact commit, including Worker build/deploy, stable workers.dev route enablement and development health verification.

## Current branch

`chore/security-wrangler-4-151-0`

This branch applies the smallest reviewed fix to the separately installed Cloudflare build-tooling graph.

## Application dependency security baseline

The committed NIVEDGE application dependency graph remains unchanged by this branch:

- Next.js is pinned to `16.3.8`.
- Sharp is resolved to the fixed `0.35.5` line in the committed application lockfile.
- source-map-js is resolved to its fixed compatible release through Next.js -> PostCSS.
- no direct override or forced semver-major update was introduced.
- manifest/lock parity, React pairing and Supabase peer compatibility remain enforced by `scripts/check-dependency-coherence.mjs`.
- `scripts/check-dependency-audit.mjs` permanently rejects high or critical findings in both full and production committed dependency graphs.

## Cloudflare tooling audit

Cloudflare tooling is deliberately installed outside the application lockfile by `cloudflare:prepare` with `--no-save --package-lock=false`. The previously reviewed pins were:

- `@opennextjs/cloudflare@1.20.6`;
- `wrangler@4.142.0`.

An isolated audit of exactly those two tooling pins found four high-severity findings and zero critical findings. The affected graph was attributable to the Wrangler/Miniflare stack:

- Wrangler itself was within the affected `4.16.0 - 4.148.0` range;
- Miniflare inherited vulnerable Sharp and Undici paths;
- Sharp was below the fixed `0.35.5` line;
- Undici was within the affected `7.0.0 - 7.29.0` range.

npm reported a non-semver-major remediation through Wrangler `4.151.0`.

OpenNext was not required to change to remediate these findings, so this branch intentionally keeps `@opennextjs/cloudflare@1.20.6`.

## Wrangler patch in this branch

`cloudflare:prepare` now exact-pins:

- `@opennextjs/cloudflare@1.20.6`;
- `wrangler@4.151.0`.

`scripts/check-cloudflare-deployment.mjs` requires that exact security-reviewed pair and retains all existing preview/deployment/routing/credential invariants.

The application `package-lock.json` is intentionally unchanged because Cloudflare tooling remains no-save and lockfile-neutral.

A one-shot isolated candidate audit built a temporary lock graph for OpenNext `1.20.6` + Wrangler `4.151.0` and passed `npm audit --audit-level=high`, confirming zero high/critical findings for that exact pair. The temporary workflow was removed before PR creation.

## Persistence isolation blocker

Issue #16 remains production-blocking for durable NIVEDGE Auth/database work.

The previously audited connected Supabase project contains PlaceAI-specific migrations/application work and must not be used by NIVEDGE.

Therefore:

- do not apply NIVEDGE M001 or any NIVEDGE DDL to that project;
- do not modify or delete PlaceAI data;
- do not point NIVEDGE runtime/Auth/persistence at that project;
- keep Paper Trades production routes at `persistence_unavailable / environment_unverified` until a dedicated NIVEDGE-only project is selected or created and safely rehearsed.

## Provider/market-data boundary

The merged provider registry requires exact reviewed provider identity and runtime environment selection. There is no default provider, implicit discovery, automatic fallback or retry loop.

Production `readOptionsWorkspace()` remains disconnected and fabricated-data free.

Issue #7 remains the mandatory gate for an approved/licensed market-data source, its display/redistribution rights and any real transport/credentials.

## Safety boundaries

No current work enables:

- a real market-data vendor or market-data transport;
- market-data credentials or endpoint URLs;
- retries, polling or provider failover;
- a populated production provider registry;
- Supabase/database writes to any PlaceAI resource;
- broker order submission;
- live trading;
- automatic paper execution;
- fabricated market values;
- advertising integration.

## External production dependencies still unresolved

- Issue #16 — dedicated NIVEDGE Supabase/Auth project.
- Issue #7 — approved broker path and licensed/authorized market-data source with display/redistribution rights.
- Issue #6 — SEBI/legal operating-model sign-off.
- Issue #8 — protected main/ruleset availability under the repository plan.

These blockers must not be silently worked around in source code.

## Next execution

1. Run the full NIVEDGE CI/typecheck/build/runtime-smoke suite on the exact Wrangler patch head.
2. Run the Cloudflare PR preview with the new Wrangler pin, including Worker build, preview creation and `/healthz` probe.
3. Treat any Wrangler command/behavior change as a regression and fix it rather than bypassing a gate.
4. Merge only if the exact final branch head is green.
5. Verify post-merge main CI and Cloudflare Development deployment/route/health on the exact merge commit.
6. After the patch is fully verified, consider a permanent audit gate for the transient Cloudflare tooling graph so its no-save installation cannot silently accumulate high/critical findings again.
7. Do not upgrade OpenNext merely because a newer release exists; require a reviewed security/compatibility reason.
8. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
