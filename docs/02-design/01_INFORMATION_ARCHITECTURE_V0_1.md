# Nivedge Information Architecture — v0.1

Status: Figma-ready functional IA, not final visual branding.

## Public / pre-client
- `/` — product thesis/trust model, no fabricated claims.
- `/experts` — directory with regulatory/evidence metadata that is lawful to show publicly.
- `/experts/[slug]` — expert identity, methodology, permitted performance verification status, disclosures.
- `/verification` — explain Broker Evidence vs Nivedge Analytics vs PaRRVA/Regulatory Verification.
- `/methodology` — metric/stress-test calculation methodology.
- `/regulatory` — registrations/disclosures/investor charter/complaint links as applicable.
- `/security` — broker credential/custody/security model.
- `/login`.

Full actionable opportunity content should be treated as a gated research-service surface pending final RA terms/consent design.

## Trader application
- `/app` — evidence/risk-oriented dashboard.
- `/app/discover` — eligible opportunities.
- `/app/opportunities/[id]` — research, evidence passport, stress summary, paper/live actions.
- `/app/compare` — expert/opportunity comparison workspace.
- `/app/stress-lab` — detailed scenario analysis.
- `/app/paper` — paper follows, paper positions, results.
- `/app/executions` — execution intents/orders/fills/journal.
- `/app/brokers` — connections/capabilities/reconnect/revoke.
- `/app/following` — followed experts/watchlists.
- `/app/settings` — account, consents, privacy.
- `/app/settings/security` — MFA/sessions/high-risk controls.

## Expert console
- `/expert` — status/tasks.
- `/expert/profile` — identity/methodology/public profile.
- `/expert/compliance` — registration/disclosures/terms status.
- `/expert/opportunities` — archive/drafts/published.
- `/expert/opportunities/new` — structured research composer.
- `/expert/performance` — private evidence analytics and public-claim eligibility.
- `/expert/verifications` — broker evidence and PaRRVA/regulatory verification status.

## Compliance / operations
- `/ops` — queues/alerts.
- `/ops/experts`.
- `/ops/research`.
- `/ops/performance`.
- `/ops/complaints`.
- `/ops/incidents`.
- `/ops/audit`.

## Critical opportunity-detail hierarchy
1. Instrument / direction / validity.
2. Expert legal/registration identity.
3. Evidence status.
4. Research rationale and timestamp.
5. Risk/invalidation/exit logic.
6. Stress-test result summary.
7. Live-vs-paper-vs-simulated labels.
8. Paper Follow action.
9. Live execution action only if eligible.
10. Disclosure/terms links.

## Visual behavior principles
- Dense evidence, restrained presentation.
- Verification states use text + icon + explanation; never color alone.
- Simulation/live/regulatory labels remain visible at all scroll depths where a metric is shown.
- Action buttons never visually outrank risk/evidence state on an opportunity screen.
- Live-order confirmation is a dedicated step, not a one-click accidental action.
