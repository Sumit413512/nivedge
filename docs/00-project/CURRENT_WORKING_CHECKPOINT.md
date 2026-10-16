# NIVEDGE Current Working Checkpoint

Date: 2026-10-16  
Gate: 4 — Development Foundation  
Primary focus: dependency security baseline and permanent CI audit gate  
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
- PR #147 merged as `1c8b13d800b29a3a7feb2c5428937c6b8189129f` and refreshed only the vulnerable transitive lock entries for Sharp and source-map-js.
- After PR #147, both the full dependency audit and production-only dependency audit reported zero vulnerabilities.
- Main CI #470 passed for `1c8b13d800b29a3a7feb2c5428937c6b8189129f`, including the complete regression suite, TypeScript, production build and runtime smoke.
- Cloudflare Development #78 passed for the same exact commit, including Worker build/deploy, stable workers.dev route enablement and development health verification.

## Current branch

`chore/security-audit-gate`

This branch converts the current zero-high/critical dependency state into a permanent CI requirement.

## Dependency security baseline

The security hardening sequence established the following reviewed state:

- Next.js is pinned to `16.3.8`.
- Sharp is resolved to the fixed `0.35.5` line through Next.js's compatible optional dependency range, with matching fixed Sharp/libvips packages in the lockfile.
- source-map-js is resolved to its fixed compatible release through Next.js -> PostCSS.
- no direct override or forced semver-major update was introduced.
- `package.json` remains exact-pinned for NIVEDGE direct dependencies.
- manifest/lock parity, React pairing and Supabase peer compatibility remain enforced by `scripts/check-dependency-coherence.mjs`.
- the base committed dependency graph currently has zero vulnerabilities in both full and production-only npm audits.

## Permanent audit gate in this branch

`scripts/check-dependency-audit.mjs` performs two independent fail-closed checks:

1. full dependency graph: `npm audit --audit-level=high`;
2. production dependency graph: `npm audit --omit=dev --audit-level=high`.

The script:

- uses the committed dependency graph;
- rejects any high or critical audit finding;
- rejects npm-audit execution failures or abnormal termination;
- applies a bounded execution timeout;
- does not mutate dependencies or run install scripts.

The main CI workflow invokes this audit immediately after dependency-coherence validation so vulnerable dependency changes fail before the long application regression suite.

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

1. Run the new dependency-audit gate on the exact branch head.
2. Run the full NIVEDGE CI/typecheck/build/runtime-smoke suite.
3. Deploy and health-probe the Cloudflare PR preview.
4. Fix any failed gate rather than bypassing it.
5. Merge only if the exact final branch head is green.
6. Verify post-merge main CI and Cloudflare Development on the exact merge commit.
7. After the permanent base dependency gate is verified, inspect the separately installed pinned Cloudflare build-tooling dependency graph before considering any tooling version change. Do not blindly upgrade `@opennextjs/cloudflare` or Wrangler.
8. Keep issue #7, issue #16 and legal/broker blockers fail closed until genuinely resolved.
