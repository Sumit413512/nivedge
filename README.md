# NIVEDGE

Status: **Gate 4 — Development Foundation / In Progress**

NIVEDGE is an India-first trading intelligence and expert-marketplace project. The deployed development application includes the trader workspace, Options screen and simulation-only Paper Trading foundation. Production sign-in, persistence, licensed market data and broker execution remain gated.

## Start here

- [Current working checkpoint](docs/00-project/CURRENT_WORKING_CHECKPOINT.md): exact verified commit, CI/deployment evidence, current batch and remaining blockers.
- [Project status](PROJECT_STATUS.md): accepted gates and implemented foundation.
- [Documentation index](docs/INDEX.md): product, requirements, architecture, security and operating records.
- [Security policy](SECURITY.md): continuing safety and isolation requirements.
- [Contributing](CONTRIBUTING.md): traced changes and verification expectations.

Dated audits and older implementation checkpoints are historical evidence. Use the current working checkpoint before resuming work; do not infer current deployment or implementation state from an older chat or document.

## Current operating state

- Repository: `Sumit413512/nivedge`.
- Cloudflare Workers is the verified preview/development deployment path. Development deployment is not production-launch acceptance.
- CI verifies domain and UI contracts, security controls, dependency audits, both Cloudflare workflow guards, TypeScript, production build, normal runtime smoke and a maintenance-mode fail-closed mutation smoke.
- OpenNext/Wrangler tooling receives a separate high/critical vulnerability audit before build/deployment preparation.
- The known PlaceAI-associated backend is explicitly rejected. NIVEDGE requires a dedicated, verified backend before Auth/persistence activation.
- Real market-data and broker integrations require the external approvals tracked in issue #7; legal operating-model sign-off is tracked in issue #6.
- Private-repository branch protection remains tracked in issue #8. Backend isolation/rehearsal remains tracked in issue #16.
- Advertising remains postponed.

## Verification

Use Node.js 22 or newer and install the committed application graph with `npm ci --ignore-scripts`.

- `npm run verify` runs the local foundation/regression chain.
- `npm run check:cloudflare-tooling-audit` resolves and audits the isolated application/tooling graph without changing the committed application lockfile.
- `npm run typecheck`, `npm run build` and `npm run smoke:foundation` verify the normal application build/runtime.
- `npm run test:maintenance-write-gate` verifies the maintenance control contract; after a build, `npm run smoke:maintenance` proves unsafe private mutations return a non-cacheable 503 before development Auth/database handling while public/read-only routes remain available.
- `npm run smoke:public-performance` runs a warmed local production-build regression budget across the public trading workflow, including bounded response size, per-route p95 timing and a concurrent burst. It is development evidence, not a production/network SLA.
- GitHub CI is the complete deployment gate; it also runs additional Options/Paper Trading tests and full/production application dependency audits.

See the current working checkpoint for the verification results of the exact commit being reviewed.
