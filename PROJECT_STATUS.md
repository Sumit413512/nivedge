# Nivedge Project Status

Version: 0.8.0 — Gate 1 conditional pass / Gate 2 active
Date: 2026-09-04

## Product
Nivedge is an India-first, broker-connected trading intelligence and expert marketplace that verifies real trade performance from broker execution data and enables traders to discover, compare, stress-test, paper-follow, and selectively execute evidence-backed trading opportunities through their own broker accounts.

## Gate state
- Gate 0 — Discovery: PASS.
- Gate 1 — Product Specification: **CONDITIONAL PASS**. Core product specification is complete; external legal/regulatory and broker/market-data decisions remain production blockers.
- Gate 2 — Design Direction: IN PROGRESS.
- Gate 3 — Architecture: NOT YET FORMALLY ACCEPTED.

## Completed specification/control work
- Product Charter, Vision, PRD, personas/JTBD, journeys, feature inventory and MVP/post-MVP scope.
- Current India regulatory research and conservative MVP execution boundary.
- IA/navigation/page/screen inventory and Figma-ready design direction.
- Functional/NFR/accessibility/performance/SEO/analytics/logging/browser requirements.
- Analytics/scoring methodology direction that separates evidence quality from risk/performance dimensions.
- Business/pricing and GTM hypotheses.
- System/broker/data/auth/API/Supabase/RLS architecture drafts and ADRs.
- Threat model, privacy/data retention, legal-page, cookie/tracking and email architecture requirements.
- Backup/recovery, incident, rollback, release, production acceptance, runbook and developer/operations references.
- Master 50-document completeness matrix; final handover is intentionally a Gate-10 skeleton.

## Engineering baseline
- Private GitHub repo on `main` with CI/governance/dependency automation.
- Deterministic lockfile and `npm ci`.
- Public evidence-first product shell with `/`, `/verification`, `/methodology`, `/security`, `/experts`.
- CI runtime smoke covers current public routes.
- Vercel Git deployments report success.
- Assigned Supabase project remains healthy and intentionally without applied product schema.
- First core identity/compliance SQL tranche exists only in `supabase/drafts/`; CI prevents accidental migration promotion.

## Non-negotiable product controls
- Live/paper/simulation/backtest/regulatory verification are distinct.
- Published opportunity history is immutable/versioned by design.
- Broker/service credentials are server-only.
- No discretionary/automatic client trading in MVP; each live order requires user confirmation.
- No fake experts, results, testimonials, customer counts or regulatory endorsements.

## Open production blockers
- Qualified India securities legal/compliance operating-model sign-off.
- Initial broker approvals/contracts and current technical capability review.
- Market-data licence/redistribution rights.
- Vercel connector access to team `team_kvt31mD1zHepHjaaB2b0uyAR` for real browser/log/screenshot verification.
- Final logo and launch brand assets.
- Transactional email provider/sender domain and final legal entity/contact details.

## Active work
Finish Gate 2 design-system/flow/content-state specification, run Gate 2 acceptance, then perform Gate 3 architecture review. Product database application, production auth and live order execution remain gated.