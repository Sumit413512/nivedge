# NIVEDGE Market Integration Readiness

Last reviewed: 2026-12-06 IST  
Scope: market-data and broker-market integration readiness. Live-order authorization is a separate legal/execution gate.

## Executive position

NIVEDGE already has substantial market-integration architecture and development evidence, but the public Indian market surface is **not production-activated**.

Current market lanes must remain separate:

| Lane | Current state | Production boundary |
|---|---|---|
| Public crypto spot | Integrated using Kraken public market data | Ongoing runtime/provider acceptance |
| Public crypto perpetual context | Integrated using Kraken public derivatives context | Ongoing runtime/provider acceptance |
| FX reference | Integrated using ECB daily reference data | Reference data only, not executable FX quotes |
| Indian public equities/options | Provider-gated / unavailable | Requires exchange-authorized or licensed platform data rights |
| User-scoped Indian broker data | Zerodha development read-only flow is implemented | Requires production broker approval, credentials and production environment acceptance |
| External chart context | TradingView mapping integrated | Context only; never treated as NIVEDGE quote/depth/fill evidence |
| Live broker execution | Disabled | Legal/compliance, broker approval and production execution acceptance remain open |

## 1. Public Indian market-data readiness

### Internally implemented

- canonical provider-neutral market quote and Option Chain domain contracts;
- instrument identity validation;
- freshness, stale and future-data rejection;
- explicit unavailable states rather than fabricated values;
- Option Chain capability and completeness evidence;
- completeness-gated PCR and Max Pain;
- provider registration and explicit registry selection;
- no implicit provider fallback;
- public Options route separated from user-scoped Zerodha development data;
- bounded Option Chain payload/rendering strategy from PR #398;
- market-data entitlement contract from PR #399 requiring `platform_redistribution` rights for public usage;
- public `/options` activation runtime from PR #401, hard-coded to `public_product`, with fail-closed unconfigured/stale/future/unavailable states;
- large Option Chain payload/render protection from PR #398: maximum 1,024 validated strikes per snapshot and an 81-row contextual initial render window.

### External outreach in progress

On 2026-12-06, platform/data-rights inquiries were sent from the connected founder mailbox to:

- NSE Data & Analytics — `marketdata@nse.co.in`;
- Global Financial Datafeeds — `sales@globaldatafeeds.in`;
- TrueData — `contact@truedata.in`.

The inquiries ask specifically for multi-user web/mobile display/redistribution, NSE/BSE cash and derivatives coverage, Option Chain prices/OI/volume/bid-ask/IV/Greeks where licensed, server-side REST/WebSocket ingestion, controlled caching, alerts, paper/simulated trading and development/preview usage. No provider is considered approved until written rights/commercial terms exist.

Latest inbound status:
- **TrueData** has moved the inquiry to its Market Data API requirement/signup form. Its standard API terms are not sufficient for NIVEDGE's multi-user public-display/redistribution and paper/simulation use case: NIVEDGE requires an explicit enterprise/platform arrangement plus the applicable exchange/regulatory approvals identified by the provider. No rights or production credential have been granted.
- No substantive inbound response from NSE Data & Analytics or Global Financial Datafeeds was present at the latest connected-mailbox check.
- Detailed qualification evidence and the exact required questions are recorded in `docs/07-operations/13_PROVIDER_QUALIFICATION_EVIDENCE_2026-12-06.md`.
- Any support-ticket access keys/links remain outside repository documentation.

### Still required before activation

1. Select the production Indian market-data source/vendor after written rights/commercial responses are reviewed.
2. Obtain written rights for NIVEDGE's exact display/redistribution model.
3. Confirm product/segment coverage: NSE/BSE cash, NFO/BFO options/futures, depth, OI, Greeks and any VIX/index fields actually displayed.
4. Implement the reviewed vendor transport adapter behind the existing provider-neutral contracts.
5. Provision production credentials only in the approved server-side secret boundary.
6. Define vendor rate-limit, reconnect, cache and outage behavior without silent provenance changes.
7. Run production freshness/completeness/instrument-identity acceptance against real provider responses.
8. Run production-domain browser, security, privacy and operational acceptance.
9. Update public capability statements only after the above evidence exists.

A technically available broker API is not sufficient for this lane unless its commercial/data rights explicitly allow platform redistribution.

## 2. User-scoped broker market-data readiness

### Zerodha development foundation already present

- broker-hosted authorization flow;
- server-side request-token exchange;
- encrypted server-side broker token handling;
- fresh TOTP/step-up boundary;
- connection/disconnection/revocation lifecycle;
- account binding;
- read-only profile/holdings/positions;
- on-demand quote and 5-level depth;
- live stream development gateway;
- instrument-master metadata;
- user-scoped Option Chain development preview;
- paper-planning handoff;
- provider-neutral safety/reconciliation contracts;
- live order submission remains disabled.

### External broker onboarding in progress

On 2026-12-06, production platform/onboarding inquiries were sent to:

- Zerodha Kite Connect business/compliance — `kiteconnect@zerodha.com`;
- DhanHQ API/partnership — `apihelp@dhan.co`.

Both inquiries explicitly keep customer broker data account-private and separate from NIVEDGE's public market-data feed. They request the multi-user platform/partner approval route, production credentials, redirect/postback requirements, static-IP/algo-registration/rate-limit obligations and user-confirmed order workflow requirements.

Latest inbound status:
- **DhanHQ** has directed NIVEDGE to its formal **Fintech Partnership** application and a team discussion covering production API access, KYC flow, revenue sharing, sandbox availability and partnership structure. This is a substantive onboarding path, not production approval.
- **Zerodha Kite Connect** has acknowledged the request as ticket **599756** and indicated a substantive response will follow. No platform/business approval or production authorization is present yet.

### Production requirements

1. Confirm the initial production broker after written onboarding/compliance responses are reviewed.
2. Obtain the broker's production app/partner/business approval.
3. Review current static-IP, algo-registration and order/API requirements for the approved operating model.
4. Provision production credentials and encryption material.
5. Verify redirect domains and production session lifecycle.
6. Run production read-only account/quote/stream/Option Chain acceptance.
7. Keep broker market data private to the owning verified account unless separate redistribution rights exist.
8. Only then evaluate live order transport under issues #6 and #7.

## 3. Persistence and background market processing

### Internally implemented

- dedicated NIVEDGE Development project separation;
- RLS/recovery/change-control foundations;
- durable market-monitoring migration in source;
- account-synced watchlists/price alerts;
- deterministic alert evaluation;
- non-price alert families;
- alert evaluation/transport persistence command contracts;
- retry/deduplication/audit semantics.

### Current blocker

Database-level inspection of NIVEDGE Development through the connected Supabase tooling still returns PostgreSQL `28P01` for both migration and read-only SQL paths.

Therefore NIVEDGE must not claim that the December 3 market-monitoring migration or newer alert persistence contracts are hosted until connector/database authentication is restored and exact hosted state is inspected.

### Remaining hosted work

- restore database connector authentication;
- verify migration receipts and exact schema;
- inspect RLS/grants/advisors;
- activate/review persistence adapters transactionally;
- add bounded scheduler/event ingestion only after persistence is verified;
- activate real notification delivery as a separate reviewed boundary;
- designate and verify the production Auth/persistence project under issue #16.

## 4. Public market-data activation sequence

The production order is intentionally strict:

1. rights/commercial approval;
2. provider registration with `platform_redistribution` scope;
3. reviewed provider adapter;
4. secret provisioning;
5. development/preview real-provider acceptance;
6. production environment designation;
7. complete the [production launch-readiness gate](../04-architecture/OPTION_CHAIN_PRODUCTION_LAUNCH_READINESS_V0_1.md), binding the exact rights/capability/transport/credential/rate/reconnect/cache/outage/instrument/freshness/browser/operations/rollback evidence;
8. production provider activation;
9. production browser/security/operational verification;
10. public capability statement update.

NIVEDGE must not skip directly from a development broker snapshot to a public market-data claim.

## 5. Remaining market-integration gates

| Gate | Status on 2026-12-06 | Remaining closure evidence |
|---|---|---|
| **M1 — Indian public data rights** | IN PROGRESS externally; TRUEDATA REQUIREMENT/ENTERPRISE RIGHTS REVIEW | Written exchange-authorized/licensed platform display/redistribution + simulation rights. TrueData requires detailed requirements and a compliant non-retail arrangement for NIVEDGE's use case; NSE Data and Global Datafeeds remain without substantive replies at the latest mailbox check. |
| **M2 — Indian public provider transport** | INTERNAL ACTIVATION SEAM HARDENED; PROVIDER PENDING | #399/#401 entitlement/runtime path is merged, and production reads now require explicit launch-readiness evidence for transport review, credential binding, rate/reconnect/cache/outage policy, instrument/freshness acceptance, browser acceptance, operations ownership and rollback. Actual vendor adapter/credentials and real-provider evidence still wait on M1/provider choice. |
| **M3 — Production broker approval** | IN PROGRESS externally; DHAN FINTECH PARTNERSHIP PATH / ZERODHA TICKET 599756 | Initial broker agreement/app/partner approval, credentials and current static-IP/algo/rate requirements. Dhan requires its Fintech Partnership application + discussion; Zerodha has acknowledged ticket 599756 but has not supplied substantive approval terms. |
| **M4 — Hosted NIVEDGE persistence** | BLOCKED | Restore Supabase DB connector authentication, verify hosted migrations/RLS/grants/advisors, then designate/accept production persistence under #16. |
| **M5 — Production operational acceptance** | PENDING external environment | Final production domain, rollback, monitoring/incident ownership, provider health, browser/security/privacy and recovery acceptance. |
| **M6 — Legal/execution approval** | BLOCKED for live orders | Qualified Indian securities counsel/compliance sign-off under #6 before live-order activation. |

These six gates, not missing UI mockups, are now the critical path to a genuine Indian-market production launch. Issue #7 contains the current vendor/broker review notes and outbound-contact record. The provider qualification evidence file contains the exact TrueData/Dhan/Zerodha decision boundaries and required written answers.

## 6. Authoritative tracking

- Product roadmap: `docs/04-architecture/24_NIVEDGE_PRODUCT_REBUILD_ROADMAP_V1.md`
- Development tracker: `docs/00-project/NIVEDGE_DEVELOPMENT_TRACKER.md`
- External integration gate: GitHub issue #7
- Legal/execution gate: GitHub issue #6
- Production persistence gate: GitHub issue #16
- Repository protection gate: GitHub issue #8

This document records readiness; it does not itself authorize a vendor, broker, paid service, production credential or live trade.
