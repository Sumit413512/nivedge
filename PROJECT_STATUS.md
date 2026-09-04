# Nivedge Project Status

Version: 0.7.0 — authoritative product definition + Gate 1 specification start
Date: 2026-09-04

## Authoritative product definition
Nivedge is an India-first, broker-connected trading intelligence and expert marketplace that verifies real trade performance from broker execution data and enables traders to discover, compare, stress-test, paper-follow, and selectively execute evidence-backed trading opportunities through their own broker accounts.

## Gate state
- Gate 0 — Discovery: PASS WITH RECORDED OPEN COMMERCIAL/LEGAL DECISIONS.
- Gate 1 — Product specification: IN PROGRESS.
- Product-specific schema, auth, API and UI work is now permitted only where traced to the approved definition and current compliance research.

## Verified engineering/infrastructure baseline
- Canonical source: private `Sumit413512/nivedge`, `main`.
- Deterministic npm lockfile committed; CI uses `npm ci` with read-only GitHub permissions.
- Production-mode runtime smoke testing is part of CI.
- Vercel Git deployments report success.
- Supabase project `cnpsvfpcxbrygynihlxs` is assigned and ACTIVE_HEALTHY; product schema remains empty.
- Gmail is connected for human/business operations; transactional email is not yet selected.
- Cloudflare is excluded by explicit user decision.
- Official logo has not been supplied; temporary wordmark only.

## Product-control decisions introduced by current regulatory research
- Indian securities expert/research surfaces are designed around SEBI-registered Research Analysts/research entities or other specifically permitted regulated persons; unregistered public trade-call creators are excluded from MVP.
- Nivedge will not hold client money or securities.
- MVP live execution is user-directed and requires explicit per-order confirmation through the user's own broker account.
- Discretionary/automatic live following is excluded from MVP; any future automation requires broker/exchange/retail-algo compliance review.
- Broker-derived transaction provenance and regulatory verification are separate concepts. Public risk/return claims must follow applicable SEBI/PaRRVA rules; broker evidence alone must not be presented as SEBI/PaRRVA verification.
- Product recommendations must not become personalized investment advice without the applicable Investment Adviser legal/regulatory structure.

## Material blockers / open decisions
- Vercel connector lacks authorization to team `team_kvt31mD1zHepHjaaB2b0uyAR`; real live browser/screenshot/console/network inspection remains blocked.
- Operating legal entity / SEBI registration strategy requires counsel and registration planning before launch.
- Commercial model is not yet frozen; RA fee collection and platform-tool fees must be separated and legally reviewed.
- Initial production broker partnerships/terms are not yet executed.
- Real-time market-data licensing/source is not yet selected.

## Current execution
Gate 1 PRD, compliance architecture, feature architecture, Figma-ready IA, broker adapter architecture, data model, RLS plan, API plan and test strategy are now being defined. No irreversible database migration is authorized by this status document alone.
