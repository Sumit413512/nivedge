# Nivedge Requirements Traceability Matrix v0.9

Date: 2026-11-25

## Launch acceptance baseline

Reviewed 2026-11-20 against [product requirements](../03-requirements/01_PRODUCT_REQUIREMENTS_V0_1.md) and [the working checkpoint](CURRENT_WORKING_CHECKPOINT.md). Count a requirement as accepted after its launch acceptance check has recorded evidence. This unweighted count covers the 16 named MVP product requirements. Production operations and later market expansions have separate acceptance criteria.

**Product scope approved: 16/16.** The project owner approved PR-001 through PR-016 on 2026-11-20.

**Launch acceptance evidence: 0/16.** The approved requirements below each have a separate release check.

| ID | Requirement | Evidence in the current baseline | Launch acceptance still required |
|---|---|---|---|
| PR-001 | Expert identity | Private development application and review workflow | Review a real application, verify registration and disclosures, then test expiry and suspension. |
| PR-002 | Secure broker connection | Provider contracts plus tested session-bound one-time state and encrypted read-credential core | Complete an approved authorization, reconnect/disconnect and verify server-only credential storage. |
| PR-003 | Broker evidence ingestion | Tested Kite equity normalization and account-bound private read adapter | Ingest real orders and fills, deduplicate replays and reconcile corrections with source provenance. |
| PR-004 | Immutable publication | Development draft, independent review, immutable snapshot and withdrawal | Approve and publish a real opportunity. Verify amendments, withdrawal and immutable history. |
| PR-005 | Evidence Passport | Private reviewed publication provenance and SHA-256 fingerprint; broker evidence unavailable | Display approved broker-derived evidence with coverage and the applicable verification layer. |
| PR-006 | Discovery and comparison | Private reviewed opportunity comparison and bounded author discovery/comparison | Discover and compare approved records through the same standardized measures. |
| PR-007 | Stress Lab | Interactive private equity what-if calculator with long/short scenarios and fixture tests | Complete the user flow with explicit assumptions, simulation labels and insufficient-data states. |
| PR-008 | Paper Follow | Durable development lifecycle and reviewed development publication-to-plan flow | Create a plan from an approved source under normal user identity, track it with approved data and verify the portfolio end to end. |
| PR-009 | Confirmed live order | Confirmation, safety controls and reconciliation contracts | Verify an approved broker order through review, confirmation, fills, cancellation and uncertain-status recovery. |
| PR-010 | Execution journal and delta | Development journal and deterministic delta calculation | Verify the delta and journal against actual reconciled broker fills. |
| PR-011 | Versioned consent | Development consent rehearsal uses the existing versioned consent schema | Verify approved terms/disclosure acceptance and re-consent under normal user identity. |
| PR-012 | Compliance review | Private expert and opportunity review workflows | Verify production reviewer queues, approval, suspension and audit history. |
| PR-013 | Private access and secrets | Development identity and paper access policies | Verify isolation across launch modules and server-only broker secrets. |
| PR-014 | Metric auditability | Reproducible owner-only closed paper calculation and input-hash audit manifest | Reproduce published metrics from versioned inputs with recorded lineage. |
| PR-015 | Authorized market data | Provider registry and private development ingestion boundary | Verify entitlements, freshness and ingestion against an approved real feed. |
| PR-016 | Accessible responsive journeys | Responsive shell and development paper browser evidence | Verify launch journeys on supported devices with keyboard, error, loading and empty states. |

## Engineering maturity estimate — November 25

This is a planning measure, not a time or cost estimate, and not launch acceptance. Equal weight is assigned to each of the 16 MVP requirements. Score the highest evidenced milestone: 0 = no scope/implementation; 25 = documented contract or scaffold; 50 = partial working implementation; 75 = development implementation with focused acceptance evidence; 100 = recorded launch acceptance. Open PRs are excluded from the merged baseline. The rubric and weights are an engineering planning convention, not owner-approved scope changes.

| Requirement | Merged baseline | Evidence / constraint |
|---|---:|---|
| PR-001 | 75 | Expert application/reviewer transitions rehearsed in dedicated development; real regulatory identity pending. |
| PR-002 | 50 | Merged #200: functioning one-time state and AES-GCM credential envelope primitives, with concurrent replay/tamper fixtures; #206 state-store draft and adapter merged after rollback and CI verification; #212 encrypted credential lifecycle draft and adapter merged after 24 rollback assertions and CI/browser verification. #222 promoted exact private storage in dedicated Development; #223 versioned key resolver, #224 actual loopback Auth/MFA and encrypted SQL credential lifecycle passed. #230 seven private session/MFA-scoped functions and NOLOGIN role promoted; 26/29 SQL assertions verified. Actual hosted trusted login/KMS and provider authorization/revocation remain pending. |
| PR-003 | 50 | Merged #204/#205 fixture-tested scoped equity order/fill normalization, exact deduplication and private account-bound read transport; #209 rollback-only private capture SQL, #211 validated capture adapter and #214 integrated encrypted read-to-capture orchestrator with revision-bound rollback draft merged. #222 private capture schema promoted; #224 integrated real local Auth/MFA and SQL persistence using synthetic source responses; #225 mandatory revision-bound write and exact read-only receipt recovery merged. #228 actual local committed-response-loss recovery; #230 restricted database role promoted. Hosted runtime connectivity, real broker rights and actual source acceptance remain missing. |
| PR-004 | 75 | Reviewed publication, withdrawal, immutable version and SQL rehearsal; #213 actual isolated MFA reviewer approval/publication/suspension browser journey passed. |
| PR-005 | 50 | Merged #198/#217 publication source lineage, deterministic fingerprint, authorized JSON snapshot audit with independently reproduced hash and withdrawal denial. Broker-derived evidence and regulatory verification missing. |
| PR-006 | 75 | Merged #197/#198 private opportunity and author discovery/comparison; CI fixtures and 11 rollback-only multi-author RLS assertions passed; isolated authenticated comparison browser acceptance passed; broker-derived performance acceptance remains pending. |
| PR-007 | 75 | Merged #196 and #202: tested arithmetic and actual isolated authenticated desktop Stress Lab result/reset journey; evidence-dependent scenarios and launch acceptance remain pending. |
| PR-008 | 75 | Durable paper lifecycle, reviewed publication-to-plan integration, 154 ingestion/exit/client/snapshot assertions. |
| PR-009 | 50 | Merged #215 functioning offline in-memory confirmed-order rehearsal integrates one-time confirmation, safety permits, one dispatch reservation, synthetic acknowledgement, timeout, conflict, partial/fill/cancelled recovery and replay/owner isolation. #218 actual SQLite cross-process CAS/restart rehearsal and #226 abrupt post-commit crash and consistent backup/restore verified. No HTTP submission, deployed durable execution runtime, real broker permission or actual fills. |
| PR-010 | 75 | Merged #207 actual authenticated journal persistence and simulated open/close browser acceptance; deterministic delta foundation; actual reconciled broker fills and delta launch acceptance remain pending. |
| PR-011 | 75 | Merged #210 actual authenticated profile onboarding, explicit first version acknowledgement and re-consent, distinct owner receipts and peer isolation. Final counsel-approved legal content and production acceptance missing. |
| PR-012 | 75 | Development expert/opportunity review and suspension SQL rehearsals plus #213 actual isolated reviewer TOTP enrollment/verification, expert approval, independent publication and suspension. |
| PR-013 | 75 | Dedicated database RLS/privilege inspection, private APIs, development ownership tests and #216 17 disposable restricted-role/session/revision assertions. #222 all 25 product tables RLS enabled; private broker storage and no client grants verified. #224 actual loopback signed recent MFA verification. #230 NOLOGIN runtime boundary deployed with zero direct table grants and zero client memberships. Hosted trusted login/KMS, secrets and production acceptance pending. |
| PR-014 | 75 | Merged #198/#207 independent closed simulated P&L audit, nonzero actual browser export (20 gross, 2 simulated charges, 18 net), versioned digest and peer isolation; #208 audited private daily simulated outcomes and access-revocation browser assertions passed. Approved public broker metric reproduction pending. |
| PR-015 | 50 | Unmounted private Kite adapter, ingestion and exact read-only lost-receipt recovery (#203); #219 opt-in bounded worker concurrency, serial default and exact receipt recovery merged. Actual provider entitlement and mounted feed remain missing. |
| PR-016 | 75 | Merged #202 actual isolated authenticated desktop/mobile discovery, comparison, Stress Lab, paper plan, export and access-revocation journey; #220 keyboard selection/calculation and 320/768/1024 viewport reflow verified; combined main browser trigger added. Full launch-device/accessibility acceptance pending. |

Merged-source engineering maturity: 1075/1600 = 67.1875%; remaining 32.8125%. Previous batch 1075/1600 = 67.1875%; unchanged because new internal evidence strengthens existing milestones rather than achieving external/runtime-dependent milestones. #222 promoted private broker storage ONLY in the dedicated Development database after explicit owner approval. #223/#224/#225/#226 merged after exact-head workflow verification. #227 and #228 merged and stable probes passed; #230 promoted and merged. #231/#232/#233 final verification pending. Engineering maturity is not launch acceptance or a time/cost estimate. No external rights, actual broker data or trading, or production activation. Launch acceptance remains 0/16. The target is approximately 10 percentage points per continuation when evidence and dependencies permit; do not inflate milestones to reach a quota.

## Earlier project controls


| ID | Requirement | Source | State | Evidence / next gate |
|---|---|---|---|---|
| REQ-001 | Product is Nivedge | User/master | VERIFIED | Repository/product documentation |
| REQ-002 | Official logo supplied later; do not invent final logo | User/master | CONTROLLED | Temporary text wordmark only |
| REQ-003 | India-first broker-connected trading intelligence + expert marketplace | Authoritative user definition | VERIFIED SPEC | Charter, Vision, PRD |
| REQ-004 | Broker execution data is a core evidence source | User definition | VERIFIED SPEC | Evidence architecture/data model; provider agreements pending |
| REQ-005 | Traders can discover/compare experts/opportunities | User definition | VERIFIED SPEC / PROTOTYPE | PRD, IA, public experts empty state |
| REQ-006 | Traders can stress-test before following/execution | User definition | VERIFIED SPEC | Analytics/scoring spec; implementation later |
| REQ-007 | Paper follow is distinct from live execution | User definition + trust controls | VERIFIED SPEC | Domain types, journeys, feature inventory |
| REQ-008 | Live execution uses trader's own broker account | User definition | VERIFIED SPEC | Broker architecture; provider approvals pending |
| REQ-009 | MVP live order requires explicit user confirmation | Regulatory architecture decision | VERIFIED SPEC | ADR + domain contracts |
| REQ-010 | No discretionary/expert-controlled auto-follow in MVP | Regulatory architecture decision | VERIFIED CONTROL | PRD/MVP scope/ADR |
| REQ-011 | Broker evidence, Nivedge analytics and regulatory performance verification remain separate | Product trust decision | VERIFIED SPEC | Verification taxonomy/ADR/UI methodology |
| REQ-012 | No fabricated experts/returns/testimonials/claims | User/master | VERIFIED CONTROL | Public shell uses real empty states only |
| REQ-013 | Published opportunities are versioned/immutable | Integrity requirement | VERIFIED SPEC | Domain contract/data model; implementation later |
| REQ-014 | Evidence provenance/coverage/freshness is visible | Product requirement | VERIFIED SPEC | Evidence Passport/analytics specs |
| REQ-015 | Every exposed Supabase product table has RLS | Supabase/security | VERIFIED FOR DEVELOPMENT SCOPE | Dedicated development migrations and isolated paper access tests; launch schema acceptance pending |
| REQ-016 | Broker/service credentials remain server-only | Security | VERIFIED DESIGN | Env contract, threat model, ADR; runtime implementation later |
| REQ-017 | Versioned legal documents and consent evidence | Compliance/privacy | DESIGNED | Core schema draft + legal requirements |
| REQ-018 | Expert regulatory identity/eligibility is represented explicitly | India-first compliance | DESIGNED | Core schema draft; final rules pending counsel |
| REQ-019 | Qualified review of SEBI operating model before launch | Regulatory research | BLOCKED EXTERNAL | GitHub issue #6 |
| REQ-020 | Production broker approval/contract and capability matrix | External integration | BLOCKED EXTERNAL | GitHub issue #7 |
| REQ-021 | Market-data rights documented before platform redistribution | Regulatory/commercial | BLOCKED EXTERNAL | Third-party inventory / issue #7 |
| REQ-022 | DPDP/privacy controls mapped to actual collected data | India privacy | IN PROGRESS | Privacy/data retention/data-classification specs; final implementation later |
| REQ-023 | Accessible user-facing web product | Master/NFR | VERIFIED SPEC | WCAG 2.2 AA target; Gate 6 evidence later |
| REQ-024 | Responsive mobile/tablet/desktop/wide QA | Master | DEVELOPMENT COVERAGE | Browser/device matrix and development workspace checks; production journeys pending |
| REQ-025 | Performance budgets and production measurement | Master/NFR | VERIFIED SPEC | Performance requirements; production evidence later |
| REQ-026 | SEO stays disabled until launch/legal readiness | Integrity/SEO | IMPLEMENTED CONTROL | noindex baseline + SEO spec |
| REQ-027 | Structured operational/security/audit logging with redaction | Security/ops | VERIFIED SPEC | Logging requirements; implementation later |
| REQ-028 | GitHub CI is deterministic and secret/change-control aware | Master | VERIFIED IMPLEMENTED | `npm ci`, secret scan, product/change gates, build/runtime smoke |
| REQ-029 | Supabase migrations are reviewed before production application | Master/security | VERIFIED IMPLEMENTED CONTROL | Reviewed migrations and guarded development promotion; production application remains pending |
| REQ-030 | Backup/recovery/incident/rollback/release/live acceptance are documented | Master | VERIFIED SPEC | `docs/07-operations/` |
| REQ-031 | Deployment environment is verified against the current release | Release records | DEVELOPMENT VERIFIED | Cloudflare Workers development release; production hosting acceptance pending |
| REQ-032 | Gmail is human/business ops only until transactional provider is selected | Architecture decision | VERIFIED CONTROL | Email/service inventory |
| REQ-033 | Real production must be browser/console/network/screenshot verified | Master | PENDING PRODUCTION ACCEPTANCE | Development release has browser and HTTP evidence; production pilot required |
| REQ-034 | Master 50-document documentation set exists before full coding | Master | VERIFIED STRUCTURE | Documentation completeness matrix; final handover remains intentional skeleton |
| REQ-035 | Product scoring must expose evidence/risk dimensions and avoid unsupported guaranteed probability | Trust/product | VERIFIED SPEC | Analytics Scoring Spec |
| REQ-036 | Official legal pages are versioned and match real operating model | Master/compliance | REQUIREMENTS COMPLETE / COPY BLOCKED | Legal page requirements; final counsel/entity/provider facts pending |

## Traceability rule
Implementation commits must reference the requirement/ADR/issue they satisfy. A requirement moves to VERIFIED IMPLEMENTED only after source, tests and appropriate runtime/live evidence exist; specification alone is not implementation.
