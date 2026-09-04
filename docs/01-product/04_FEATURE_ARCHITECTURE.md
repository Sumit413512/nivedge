# Nivedge Feature Architecture — v0.1

## A. Trust & Identity
- Trader account/security.
- Expert regulatory identity.
- Registration/disclosure verification.
- Consent/MITC versioning.
- Verification status badges with precise semantics.

## B. Broker Evidence Fabric
- Broker connections.
- Read/sync orders/trades/positions.
- Raw-event provenance.
- Canonical normalization.
- Fill reconciliation.
- Opportunity-to-execution attribution.
- Evidence coverage calculations.

## C. Expert Marketplace
- Expert directory.
- Expert profile.
- Research/opportunity publishing.
- Immutable opportunity versions.
- Follows/watchlists.
- Compliance-gated full research access.

## D. Intelligence
- Evidence Passport.
- Comparison workspace.
- Performance analytics.
- Sample-quality indicators.
- Slippage/latency analysis.
- Concentration and drawdown analysis.
- Separate private analytics versus public permitted claims.

## E. Stress Lab
- Cost/slippage stress.
- Delay/fill stress.
- Size/liquidity stress.
- Stop-gap stress.
- Losing-sequence stress.
- Historical bootstrap/Monte Carlo only when methodology and limitations are explicit.

## F. Follow & Execute
- Paper Follow.
- Execution intent.
- Pre-trade validation.
- Explicit confirmation.
- Broker order placement.
- Order/fill status.
- Execution journal.
- Disconnect/kill controls.

## G. Expert Console
- Profile/compliance state.
- Opportunity composer.
- Evidence connection status.
- Performance-verification status.
- Research archive/version history.

## H. Compliance & Operations
- Expert review queue.
- Content review/hold/suspend.
- Registration expiry monitoring.
- Complaint/incident registry.
- Audit/event explorer.
- Evidence/metric reproduction tooling.

## Signature differentiators
### Evidence Passport
A machine-readable and human-readable provenance record for every material metric/opportunity.

### Execution Reality Delta
Compare opportunity reference assumptions to real user/expert broker fills: delay, slippage, fill rate and realized execution variance.

### Verification Coverage
Show what percentage/count of a track record is backed by eligible broker evidence rather than letting a badge imply complete coverage.

### Stress-before-follow
Stress testing is embedded before paper/live follow, not an afterthought.

### Verification-layer separation
Broker-origin evidence, Nivedge-computed analytics and PaRRVA/regulatory verification are never conflated.
