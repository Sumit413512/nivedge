# Gate 4 Contract Guards v0.2

Gate 4 adds zero-dependency source controls before feature expansion.

## Domain invariant guard
`npm run check:domain-invariants` fails CI if accepted trust/safety architecture drifts in high-risk areas:
- live/paper/simulation/backtest execution-mode vocabulary;
- distinct source/broker/Nivedge/regulatory verification layers;
- durable `unknown_reconciling` execution status;
- opportunity-version binding;
- explicit execution confirmation contract;
- prohibition on automatic compensating opposite trades;
- canonical resolved product definition;
- obvious unsupported public claim phrases in app source.

This is a contract drift guard, not a substitute for future unit/integration/E2E tests.

## Documentation completeness guard
`npm run check:documentation-set` asserts that the master-required documentation source files remain present and that the 50-item completeness matrix still maps items 1–50.

## No new test dependency
The guards use Node's standard library. This avoids adding a test framework before behavior exists that benefits from one. Gate 4/5 will add behavior-level tests alongside real domain services/repositories.

## Architecture alignment repair
`ExecutionIntentStatus` now uses `unknown_reconciling`, matching the accepted broker execution/reconciliation architecture. The old `reconciliation_required` label is rejected by CI to prevent ambiguous reintroduction.

## Dependency coherence guard
`npm run check:dependency-coherence` prevents dependency drift that deterministic install alone does not express as a product rule:
- runtime and development dependencies remain exact semantic-version pins;
- the package manifest, lockfile root and installed-package lock entries agree;
- `react` and `react-dom` stay on the same exact version;
- `@types/react` and `@types/react-dom` stay on the same major/minor lines as their runtimes;
- the pinned `@supabase/supabase-js` version satisfies the peer contract declared by `@supabase/ssr`.

The guard is intentionally zero-dependency and fails closed on an unsupported Supabase peer-range format so dependency-policy changes require deliberate review.
