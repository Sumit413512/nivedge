# Nivedge Project Control Ledger

Last updated: 2026-10-21 (Asia/Kolkata)

| Field | Current state |
|---|---|
| Project | Nivedge |
| Current Phase | Gate 4 — Development Foundation |
| Current Iteration | Development ingestion, automatic exits and complete portfolio in release verification; real feed and production acceptance remain |
| Gate 0 | PASS |
| Gate 1 | CONDITIONAL PASS |
| Gate 2 | PASS |
| Gate 3 | CONDITIONAL PASS — external legal/broker conditions carried |
| Gate 4 | IN PROGRESS |
| Repository | Private `Sumit413512/nivedge`, `main` |
| Latest verified implementation checkpoint | Preceding lifecycle release PR #170 at `ca1c1537cbdcb4e3f530b3da5f7a289d28b828cf`; current ingestion/exit/portfolio release evidence on its PR/handoff. Historical workspace evidence: PR #168, `b1f43993a87e66db29bad2c0ee5b1e733971e172`; [CI](https://github.com/Sumit413512/nivedge/actions/runs/39432440322) and [development deployment](https://github.com/Sumit413512/nivedge/actions/runs/39432440296) passed; deployed API/browser acceptance passed |
| Vercel | Secondary/legacy deployment signal; Vercel-specific connector inspection remains scope-dependent |
| Supabase | Dedicated NIVEDGE Development `pnnnujpxugsuiqmcatcz`: M001 and development paper migrations retained, 14 migration receipts; PlaceAI `cnpsvfpcxbrygynihlxs` remains forbidden; production activation remains gated |
| Gmail | Human/business operations only; transactional provider TBD |
| Cloudflare | Verified development platform: PR previews plus stable `https://nivedge.jagtapsumit192005.workers.dev`; no custom domain/DNS route yet |
| Logo | Official asset pending; semantic design slots preserved |

## Frozen architecture invariants
- modular monolith at MVP scale with typed domain/adapters;
- server-only broker/application secrets;
- broker/paper/simulation/regulatory evidence separation;
- immutable published opportunity versions;
- capability/resource authorization plus RLS defense in depth;
- explicit-confirmation live order intent with fresh TOTP/AAL2 step-up;
- durable idempotency/submission attempts/unknown reconciliation state;
- staged migration sequence; live execution tables are late-gated;
- broker submission acknowledgment is not execution/fill proof;
- PlaceAI and Nivedge remain completely separate products, repositories, data models, databases and deployment decisions.

## Gate 4 completed foundation
- provider reconciliation response normalization is pure and fail-closed: exact provider/order/correlation identity and original quantity are re-bound, coherent fill evidence distinguishes acknowledged/partial/filled state, zero-fill terminal cancellation/rejection is preserved, duplicate correlation matches/identity drift/fill-terminal contradictions become explicit conflicts, and malformed/non-2xx/transport-unknown/future states remain `still_unknown` without enabling HTTP, credentials or automatic resubmission;
- deterministic provider-side correlation and provider-bound reconciliation transport planning now prevent ambiguous-response recovery from relying on price/quantity/time guesses; all fallback plans remain non-executable and reconcile-before-resubmit;
- verified-claims SSR auth/session boundary, provider-neutral primary-auth gate, TOTP factor lifecycle and scoped session revocation;
- reusable provider-neutral Account Security manager with transient TOTP enrollment state, explicit factor-removal/session-revocation confirmation and no production route mounting until the dedicated Nivedge Auth environment is verified;
- deny-by-default resource capability authorization;
- M001 exact-scope/RLS/least-privilege/consent/public-private source controls and 39-case rehearsal specification;
- empty-by-default composed marketplace repositories;
- controlled expert/opportunity indexes and fail-closed Evidence Passport/opportunity/stress routes;
- evidence, methodology, risk, broker state, registration, coverage, stress, compliance, audit, consent, account-security and execution-review UI primitives;
- current broker integration policy catalog and separate evidence/execution adapter contracts for Upstox, Zerodha Kite Connect and DhanHQ Partner without live clients or credentials;
- canonical instrument/order validators normalize provider-neutral identity and fail closed on unsupported markets/sides/order/product types, unsafe quantities and invalid order-type price-field combinations before provider-specific pre-trade checks;
- execution intent lifecycle helpers create draft version 1, revalidate before review, invalidate review on edits with version increment, bind confirmation to exact user/intent/draft version, and consume confirmation exactly once before the submitting state;
- shared domain text/timestamp validation is reused by Paper Follow and execution lifecycle boundaries;
- durable submission-attempt contracts derive a stable versioned idempotency reference, re-bind persisted attempts to the exact intent before dispatch, persist one-way dispatch state before command creation, and model acknowledged/rejected/unknown outcomes without blind retry;
- restart/timeout ambiguity can reconstruct reconciliation context from the original local attempt/order/idempotency/dispatch evidence even when no provider order ID exists;
- reconciliation application preserves `unknown_reconciling` for `still_unknown` and `conflict`, records monotonic check/conflict evidence, rejects provider identity drift, and resolves matched evidence only to explicit normalized acknowledged/partial/filled/cancelled/rejected states;
- resource-bound global/provider/account/opportunity kill controls produce a typed live-execution permit only when all controls are enabled;
- provider-neutral pre-trade policy validates exact opportunity/broker/instrument binding, live/published/unexpired state, order-place capability, market-state/reference freshness, configured quantity/notional/price tolerance, risk acknowledgement and policy-driven margin evidence;
- the `prepared -> dispatched` transition requires kill-control, pre-trade, provider-readiness and provider-order-compatibility permits at one dispatch timestamp and durably records all four proof sets before broker-command reconstruction;
- the execution-intent time window is revalidated at final pre-trade, durable dispatch and broker-command reconstruction; the exact `expiresAt` instant is non-dispatchable and persisted post-expiry dispatch evidence fails closed;
- broker-connection successful-sync freshness is policy-driven and fail-closed: missing/stale evidence blocks pre-trade, future-dated evidence is malformed, and the sync timestamp + maximum age are persisted/revalidated at dispatch and command reconstruction;
- provider-execution readiness is a separate fail-closed permit requiring explicit live-access approval, server-side credential configuration when required, and exact registered static-IP evidence when provider policy requires order-mutation whitelisting; the proof is durably retained through dispatch/reconciliation;
- provider-order compatibility is a fourth fail-closed permit binding current provider instrument identity/segment, quantity step/lot, tick size, product/order eligibility and validity mapping; MARKET/STOP_MARKET remain disabled until market-protection semantics are modeled;
- provider-order encoding is pure and credential-free: approved broker commands encode to reviewed Upstox V3, Zerodha regular and DhanHQ V2 payload shapes without performing HTTP;
- provider submission-response normalization is pure and fail-closed: only trustworthy single-order acknowledgements become `broker_acknowledged`, Dhan `REJECTED`/`EXPIRED` become authoritative rejection, and malformed/non-2xx/transport-ambiguous/unexpected multi-order observations remain `unknown_reconciling`; acknowledgement never implies fill;
- broker execution commands and reconciliation requests now carry the exact durable `brokerConnectionId`; execution adapter methods no longer accept a separate ambient connection ID that could drift from the confirmed intent;
- provider submission transport planning binds reviewed provider origin/path/content-type/non-secret-header/auth-shape policy to the exact connection-bound command and an opaque server-side credential-bundle reference; policies are runtime-frozen, the planner performs no HTTP and automatic retry is explicitly forbidden in favor of reconciliation;
- Cloudflare PR previews and the stable workers.dev development target use pinned OpenNext/Wrangler tooling, structured API-derived routing state and health verification; preview setup uses the documented Worker script subdomain API with both the stable route and Preview URLs enabled, and CI forbids preview logic from disabling the stable route; no custom domain/DNS route is attached;
- Paper Follow domain foundation with explicit non-live provenance requirements, finite positive price/quantity validation, strict timezone-aware ISO 8601 calendar/clock validation and CI-enforced runtime behavior tests;
- Execution Reality Delta `erd-0.1.0` computation foundation with CI-verified behavior tests;
- runtime config blocks the known PlaceAI Supabase project before Nivedge browser/server/proxy clients can use it;
- Supabase URL configuration is restricted to clean HTTPS origins while preserving supported custom-domain endpoints;
- application site URL is restricted to a clean origin with HTTPS outside localhost/loopback development;
- high-risk step-up policy has executable boundary tests for AAL2/TOTP freshness and skew;
- broker submission/reconciliation contracts preserve `unknown_reconciling` even when no provider order ID was received and prohibit provider-ID-only reconciliation;
- dependency integrity is CI-enforced for exact pins, manifest/lock parity, React pairing and Supabase peer compatibility;
- production runtime smoke asserts the full approved response-header baseline and framework-header suppression;
- CI verifies foundation, secrets, dependency coherence, product gate, migration control, M001 scope/RLS plan, domain/auth/read-model/design/broker/paper-follow invariants, canonical-order runtime behavior, execution-confirmation lifecycle behavior, submission idempotency/recovery behavior, reconciliation application behavior, live-execution kill-control behavior, pre-trade safety/intent-expiry/broker-freshness behavior, provider-execution readiness behavior, provider-order compatibility/encoding/submission-normalization behavior, executable step-up behavior, Paper Follow runtime behavior, project/environment isolation, ERD behavior, TypeScript, production build and runtime smoke.

## Gate 4 next work
1. Complete reviewed real-quote ingestion, automatic exits and fresh portfolio marks/totals. The current development implementation persists preparation, simulated opening, manual closing, fills and a P&L ledger; [acceptance](../09-testing/17_DEVELOPMENT_PAPER_POSITIONS_2026-10-21.md) distinguishes verified fixture workflows from unavailable real feeds.
2. Connect approved source publication and user-facing paper creation to the existing immutable-source boundary. Do not expose synthetic rehearsal sources as real opportunities.
3. Complete portfolio/history integration and controlled onboarding. `/development/paper` is released; public `/paper-trades` remains gated.
4. Complete production Auth configuration, password security, MFA/recovery and consent acceptance. Development sign-in/profile acceptance is complete and does not constitute production Auth acceptance.
5. Implement provider-specific HTTP/runtime integrations only after approval, credentials, static-IP, licensing and legal requirements are met. Existing pure contracts do not enable live execution.
6. Finish production-domain, observability, backup/recovery, operational and end-to-end release acceptance before launch.

Dedicated project creation, M001 rehearsal/promotion, generated types/compatibility and development Auth/API are completed prerequisites, not tasks to repeat. PR #167 added durable draft/journal storage; PR #168 added private history and the authenticated workspace. See [current checkpoint](CURRENT_WORKING_CHECKPOINT.md) and [workspace acceptance](../09-testing/16_DEVELOPMENT_PAPER_WORKSPACE_2026-10-20.md).

## External production blockers
Issues #2, #6, #7, #8 and #16 retain their unresolved production scope. Dedicated development isolation has been resolved; issue #16 is no longer a blanket block on NIVEDGE Development migrations. Production promotion remains subject to its remaining acceptance requirements. Branch/ruleset enforcement on this private repo remains unavailable under the recorded GitHub plan/tooling state. Do not infer approval for live trading, production activation or a billing change from development acceptance.
