# Nivedge User Journey Map v0.1

## Trader journey

### 1. Discover
Goal: understand why Nivedge is different from a signal feed.
Evidence shown: methodology, verification layers, risk/return disclaimers, supported-data definitions, no fabricated performance cards.
Failure state: user interprets broker-derived evidence as regulatory performance verification.
Control: every evidence surface uses explicit provenance labels.

### 2. Create account / accept current legal terms
Goal: establish identity and versioned consent.
Required states: unauthenticated, verification pending, terms changed, consent withdrawal where applicable.
Control: consent record references immutable legal-document version.

### 3. Connect broker
Goal: authorize Nivedge to read supported broker data and, only where separately authorized, prepare user-directed execution.
Required states: provider unavailable, expired token, partial permissions, reconnect required, unsupported account/product.
Control: provider secrets remain server-side; user sees requested capabilities before consent.

### 4. Evaluate expert
Goal: compare evidence, not promotion.
Surfaces: regulatory identity, evidence coverage, observation window, sample adequacy, drawdown/risk, consistency, execution sensitivity, methodology version, conflicts/disclosures.
Failure state: insufficient data.
Control: show 'insufficient evidence' rather than imputed score.

### 5. Evaluate opportunity
Goal: understand exact opportunity version and risk before following.
Surfaces: instrument/market, thesis, entry/exit/risk parameters where legally permitted, publication timestamp, version history, evidence source, restrictions and disclosures.
Control: material edits create a new version.

### 6. Stress-test
Goal: test whether economics survive adverse execution assumptions.
Inputs may include slippage, latency, fees, missed fills and scenario shocks using approved methodology/data.
Output: scenario results are simulation, never relabelled as live performance.

### 7. Paper-follow
Goal: observe process without capital risk.
Control: virtual fills are clearly labelled; assumed execution model is visible.

### 8. Live execution
Goal: send a user-approved order through the user's broker.
MVP control: explicit confirmation for each live order; confirm broker/account, instrument, side, quantity, order type, displayed price context, opportunity version and risk acknowledgement.
Failure states: broker reject, stale opportunity, market closed, insufficient funds/margin, token expiry, duplicate submit, timeout/unknown status.
Control: idempotency + broker reconciliation; never infer success from a client timeout.

### 9. Post-trade review
Goal: compare intended opportunity, order intent, broker acknowledgement and actual fills.
Surfaces: execution delta, fees where available, slippage, realized/unrealized outcomes, provenance and reconciliation state.

## Expert journey
1. Apply / create expert profile.
2. Submit regulatory identity and publication eligibility evidence.
3. Accept expert terms/conflict obligations.
4. Connect supported broker evidence sources.
5. Import and normalize eligible execution history.
6. Review evidence coverage and exclusions.
7. Draft opportunity with required disclosures.
8. Publish immutable opportunity version after eligibility checks.
9. Observe paper/live follower outcomes only at the aggregation/privacy level permitted by policy.
10. Maintain disclosures, regulatory status and complaint responses.

## Compliance / operations journey
1. Review expert onboarding and regulatory identity.
2. Verify evidence provenance and classification.
3. Review restricted claims/content before publication where required.
4. Manage complaints, takedowns, suspensions and disclosures with audit evidence.
5. Investigate execution/evidence anomalies without editing historical truth.
6. Record decision actor, reason, timestamp and affected entity/version.

## Universal UX rules
- Live, paper, simulation/backtest and regulatory verification are visually and semantically distinct.
- No success message until authoritative state is known.
- Stale or incomplete evidence is visible, not hidden.
- Risk and provenance precede execution CTA hierarchy.
- Destructive/high-risk actions require explicit confirmation and recovery path.