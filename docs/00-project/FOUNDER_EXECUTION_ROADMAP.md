# NIVEDGE founder execution roadmap

Status: proposed execution baseline; not a production acceptance certificate.
Historical baseline: 25 November checkpoint, 1075/1600 engineering points, 0/16 launch acceptance. Reconcile against current main and CI before updating either metric.

## Operating rules
- Keep repository private and NIVEDGE infrastructure isolated from PlaceAI.
- Use scoped branches and reviewed PRs; require relevant CI and regression evidence before merging. Never bypass failed checks.
- No real orders, paid services, production credentials, public launch or binding external commitments without separate approval.
- Record each batch's scope, owner, dependencies, acceptance evidence, rollback and residual risks. Unknown is not passed.
- Never store secrets or customer data in source, fixtures or logs.

## Delivery register
| Batch | Scope | Acceptance evidence | Status |
|---|---|---|---|
| 1 | Roadmap and baseline reconciliation | Reviewed register and current CI inventory | In review |
| 2 | Source and deployment containment | Private repo, MFA/branch controls, preview access tests, secret inventory, source-map review | Pending |
| 3 | Backend completion | Reconcile PRs 238/239 and issues 8/16; auth, authorization, bounded requests, isolation, recovery tests | Pending |
| 4 | Market and IP validation | Dated competitor evidence, customer interviews, counsel review, prior-art search | Pending |
| 5 | Evidence Passport | Versioned provenance, timestamps, source rights, immutable revision history and replay tests | Proposed |
| 6 | Thesis Decay | Explicit assumptions, freshness rules, invalidation tests, no unsupported predictions | Proposed |
| 7 | Counter-Evidence | Conflicting evidence retrieval, provenance, uncertainty and adversarial tests | Proposed |
| 8 | Execution Reality Delta | Reconcile existing implementation; deterministic cost/slippage/fill tests and simulation labels | Pending |
| 9 | Enterprise API | Tenant isolation, scoped keys, quotas, revocation, audit, contract tests | Proposed |
| 10 | Reliability | Load budgets, failure injection, restore drill, documented RPO/RTO | Pending |
| 11 | External permissions | Counsel classification (issue 6), provider and data rights (issue 7), signed approvals | Blocked externally |
| 12 | Commercial validation | Interview evidence, pilot commitments, measured value and unit economics | Pending |
| 13 | Premium UI | Approved design, accessibility, responsive browser checks, no misleading financial claims | Deferred |
| 14 | Release assurance | Independent security assessment, remediation, all launch gates evidenced | Pending |
| 15 | Controlled pilots | Signed scope, support/incident process, consent, rollback and launch approval | Deferred |

## Security and IP gates
Inventory public endpoints, preview aliases, caches, client bundles, source maps and secrets. Restrict development access; keep marketing public only when approved. Confirm authentication and authorization server-side, deny by default, verify cross-tenant negative cases. Rotate exposed credentials if discovered; do not log values. Track dependency vulnerabilities and remediation. Document ownership, contributor IP assignment, confidentiality and third-party licences. Trademark, copyright and patent decisions require qualified review; novelty is unverified.

## Commercial hypotheses
B2B-first with individual subscriptions as a secondary channel. Validate research-team workflows before building broad automation. Evidence Passport, Thesis Decay and Counter-Evidence are hypotheses, not established novel inventions. Measure research time saved, evidence coverage, freshness and pilot willingness to pay. Pricing and domain choices remain proposals; no purchases authorized.

## Batch exit record
For each batch record commit SHA, PR, test commands and results, environment, migration impact, security findings, rollback steps, unresolved dependencies and explicit go/no-go. A documentation commit alone does not close an engineering or launch gate.
