# Nivedge Project Status

Version: 1.0.27 — Gate 4 Cloudflare preview-cleanup reliability checkpoint
Date: 2026-10-01

## Gates
- Gate 0 Discovery: PASS.
- Gate 1 Product Specification: CONDITIONAL PASS.
- Gate 2 Design Direction: PASS.
- Gate 3 Architecture: CONDITIONAL PASS.
- Gate 4 Development Foundation: IN PROGRESS.

## Verified Gate 4 foundation
- Request-scoped Supabase SSR refresh plus verified `getClaims()` identity boundary.
- Deny-by-default resource/capability authorization with TOTP/AAL2 high-risk step-up; live confirmation requires fresh TOTP.
- Provider-neutral primary-auth configuration remains intentionally empty until enabled Supabase Auth methods are verified.
- TOTP enrollment/challenge/verification/factor-removal adapters retain transient-secret and explicit-confirmation boundaries.
- A provider-neutral Account Security manager now composes assurance refresh, TOTP enrollment/verification, explicit-confirmation factor removal and scoped session revocation; it remains deliberately unmounted until the dedicated Nivedge Auth environment is verified.
- Session revocation uses explicit `local`, `others` and `global` scopes without exposing session tokens.
- Empty-by-default expert/opportunity/evidence repositories and composed marketplace read model.
- Controlled `/experts` and `/opportunities` pages plus fail-closed `/experts/[slug]`, `/opportunities/[versionId]` and simulation-only `/opportunities/[versionId]/stress` route contracts.
- Evidence/risk/workflow/trust/compliance/account-security UI primitives are source-guarded against fabricated claims and unsafe execution semantics.
- Broker adapter/policy foundation covers Upstox, Zerodha Kite Connect and DhanHQ Partner constraints without HTTP clients, credentials or production-order activation.
- Broker evidence and execution interfaces are separate; submission acknowledgment is not fill evidence; ambiguous submission must reconcile before retry.
- Paper Follow remains explicitly non-live and requires supplied market-data provenance/methodology before a simulated fill can exist; runtime evidence validation rejects non-finite/non-positive price or quantity values and malformed timezone-aware ISO 8601 timestamps, including impossible calendar/clock values.
- Execution Reality Delta `erd-0.1.0` computes evidence-derived latency, fill, quantity, slippage and cost deltas and fails closed on invalid evidence.
- M001 remains draft-only and is CI-guarded for exact scope, RLS, least privilege, immutable consent and public/private separation.
- M001 has 39 machine-readable positive/negative RLS cases and a non-production rehearsal plan; none are falsely marked executed.
- Nivedge runtime configuration rejects the known PlaceAI Supabase project ref `cnpsvfpcxbrygynihlxs`; CI executes positive/negative isolation tests so browser, server and proxy clients fail closed on that project.
- Supabase endpoints must now be clean HTTPS origins: credentials, service paths, query strings and fragments are rejected while clean custom-domain origins remain supported.
- Application site URLs are treated as security-sensitive origins: credentials/path/query/fragment are rejected and HTTPS is required outside localhost/loopback development.
- High-risk AAL2/TOTP step-up policy now has executable behavior coverage for all freshness windows, exact cutoffs, clock-skew tolerance, latest-method semantics and typed failures.
- Broker submission receipts are discriminated: acknowledged receipts require provider order identity, while `unknown_reconciling` can safely exist without it.
- Broker reconciliation no longer requires a provider order ID; it can start from durable local submission evidence and resolve only to `matched`, `still_unknown` or `conflict`.
- Canonical instrument/order construction now fails closed at runtime: instrument identity is normalized, markets/sides/order/product types are allowlisted, quantity must be a positive safe integer, and market/limit/stop price-field semantics are enforced before provider-specific pre-trade checks.
- Execution intent lifecycle now has executable domain transitions: new intents start at draft version 1, review preparation revalidates the order, edits invalidate review and increment the draft version, confirmation binds exact user/intent/version, and confirmation is single-use before submission.
- Submission attempts now have a durable domain model with deterministic versioned idempotency references, exact intent/user/broker/draft binding, one-way `prepared -> dispatched` semantics, broker-command derivation from the durable order snapshot, authoritative acknowledgement/rejection outcomes, and non-retry-safe `unknown_reconciling` recovery.
- Reconciliation outcomes now apply through the domain: `still_unknown` and `conflict` remain non-retry-safe, reconciliation timestamps are monotonic, conflicts retain candidate provider-order evidence, matched outcomes require consistent provider identity plus a normalized broker state, and matched rejection requires a reason.
- Live-execution kill controls are executable and resource-bound: global/provider/account/opportunity controls must all be enabled and bind the exact intent/provider/connection/opportunity.
- Provider-neutral pre-trade safety is now executable: final dispatch checks exact published/live/unexpired opportunity state, active broker/order-place capability, current market-state/reference evidence, configured quantity/notional/price-deviation limits, exact risk acknowledgement, and policy-driven margin evidence without inventing broker-specific lot/tick/price-band rules.
- The durable `prepared -> dispatched` transition now requires four permits at the same dispatch timestamp — kill-control, provider-neutral pre-trade safety, provider-execution readiness and provider-order compatibility — and persists their evidence before a broker command can exist.
- Execution intent validity now remains enforced through the final outbound boundary: pre-trade returns `execution_intent_expired` at the exact expiry cutoff, durable dispatch requires `createdAt <= dispatchedAt < expiresAt`, and broker-command reconstruction rejects persisted post-expiry dispatch evidence.
- Broker connection freshness is now policy-enforced: active status alone is insufficient; missing/stale/future-dated successful-sync evidence fails closed, the allowed permit carries the sync timestamp + maximum permitted age, and durable dispatch/broker-command reconstruction independently revalidate that freshness proof.
- Provider execution readiness is an independent dispatch permit: live provider access must be explicitly approved, required server-side credentials must be configured, and provider static-IP requirements must be proven from dispatch-time environment evidence. The durable attempt retains policy/environment/static-IP proof and broker-command reconstruction revalidates it.
- Provider-order compatibility is the fourth dispatch permit: current provider instrument evidence binds exact provider instrument identity/segment, quantity-step or lot, tick size, allowed provider product/order codes and validity mappings; missing, expired, ambiguous or misaligned evidence fails closed. MARKET and STOP_MARKET remain non-live until provider market-protection semantics are explicitly modeled.
- A pure provider-order encoder now converts an already safety-authorized broker command into reviewed Upstox V3, Zerodha regular-order or DhanHQ V2 request shapes. It performs no HTTP calls, reads no credentials and keeps Dhan client/correlation context explicit rather than inferred.
- Provider submission observations are now normalized through a pure fail-closed boundary: trustworthy single-order placement acknowledgements become `broker_acknowledged`, authoritative Dhan `REJECTED`/`EXPIRED` states become `rejected`, and malformed/non-2xx/transport-ambiguous/unexpected multi-order observations become non-retry-safe `unknown_reconciling`. Placement acknowledgement never becomes fill evidence.
- Broker execution is now connection-bound end to end: the exact `brokerConnectionId` is embedded inside both submission commands and reconciliation requests, while `BrokerExecutionAdapter.submitOrder`/`reconcileSubmission` no longer accept an ambient connection ID that could drift from the confirmed intent.
- Provider submission transport planning is now explicit but non-executable: reviewed Upstox/Zerodha/Dhan origins, paths, content types, non-secret headers and auth-shape descriptors are bound to the already authorized command plus an opaque server-side credential-bundle reference. Policies are runtime-frozen, the encoded request is generated internally from the command, no HTTP function exists, and automatic resubmission remains forbidden in favor of reconciliation.
- Provider-side correlation and reconciliation planning is now explicit: a deterministic 20-character Nivedge correlation identity binds the exact intent/attempt/broker-connection/provider/idempotency tuple and is stamped into Upstox/Zerodha `tag` and Dhan `correlationId`. Reconciliation is provider-bound; known provider order IDs use direct lookup, while lost-order-ID recovery uses Upstox tag history, Dhan direct correlation lookup, or Zerodha daily-orderbook retrieval with mandatory exact-tag filtering. The planner is pure, credential-free and never authorizes blind resubmission.
- Provider reconciliation responses now pass through a separate pure fail-closed normalizer: exact provider order/tag/correlation identity and original order quantity are re-bound before state can advance; coherent fill quantities distinguish acknowledgement, partial fill and full fill; authoritative zero-fill cancellation/rejection is retained; duplicate correlation matches, identity drift and fill/terminal contradictions become explicit conflicts; malformed, non-2xx, transport-unknown and unsupported future states remain `still_unknown`. No provider HTTP, credentials, database mutation or automatic resubmission is enabled by this layer.
- Provider order callbacks are normalized into reconciliation-only wake-up hints: callback payloads never become acknowledgement/fill/cancel/reject truth, provider timestamps are chronology-neutral, deterministic payload fingerprints support best-effort deduplication, and automatic resubmission remains forbidden.
- Callback-to-reconciliation orchestration now fails closed against durable local identity: provider/order/correlation mismatches defer; a callback order ID can narrow reconciliation only when exact canonical Nivedge correlation binds it to the durable submission; the resulting ID remains a reconciliation candidate and only a reviewed non-executable provider lookup plan is produced.
- Provider reconciliation now has a pure two-phase cycle orchestrator: preparation composes current durable reconciliation state with either server-requested or callback-triggered lookup planning; observation application re-derives the expected cycle from current intent/attempt state plus the opaque credential binding before normalizing provider evidence and applying only the domain-owned reconciliation outcome. Forged cycle references, stale credential-bundle bindings, provider/connection drift and callback identity conflicts fail closed; callback status remains non-authoritative and checkedAt monotonicity remains domain-enforced.
- Reconciliation work now has a pure scheduler/audit contract: stable non-callback request references and exact callback payload fingerprints are idempotent; all scheduled/running work for the same durable reconciliation identity coalesces; policy-controlled recent-completion coalescing applies only to server/manual/periodic requests while a new callback fingerprint may wake fresh authoritative reconciliation; request/schedule/start/completion timestamps are explicit and monotonic; lifecycle decisions emit deterministic audit envelopes that exclude raw provider bodies, credential-bundle references and secret-bearing headers. No timer, queue service, database write or provider HTTP execution is enabled by this layer.
- Reconciliation work concurrency now has a pure claim/lease/fencing contract: first claim starts work at fencing generation 1, active leases are half-open and block competing workers, expiry or cooperative release permits only the next generation to reclaim, renewals issue fresh lease evidence without changing the generation, and stale/expired lease holders are rejected before provider observations can reach domain completion. Lease policy, chronology and secret-free lease audit evidence are validated fail-closed. A future persistence layer must atomically compare-and-set work reference + latest generation + active lease reference; this checkpoint still performs no database, queue, timer or provider HTTP side effects.
- Reconciliation persistence now has a pure atomic command contract: schedule/claim/renew/release/completion decisions are converted into deterministic all-or-nothing commands with canonical execution/work/lease/work-set snapshot preconditions, unique audit predicates and deterministic command receipts. Concurrent schedulers/workers may calculate candidates from the same old snapshot, but only one future compare-and-set transaction may commit; stale commands require reload/recompute, while an existing matching receipt is an idempotent already-applied result. Completion binds old execution + running work + current fenced lease and atomically writes resulting execution state, completed work, cleared lease ownership, both audits and the receipt. Initial lease claims now preserve the scheduler work-start audit so lifecycle and lease ownership evidence cannot split across transactions. No persistence adapter, SQL/RPC, database mutation, queue runtime, provider HTTP or automatic resubmission is enabled by this layer.
- Cloudflare Workers deployment is verified for development: PR previews build through Next.js 16.3.6 + Webpack + OpenNext 1.20.6, and the stable `nivedge` workers.dev development target is deployed from `main`, script-route enabled, API-resolved and exact-JSON health-probed.
- Cloudflare PR preview setup now preserves the already-deployed stable `nivedge` workers.dev script route while enabling Preview URLs; CI rejects preview workflow logic that disables the stable route or mutates the beta Worker subdomain endpoint instead of using the documented Worker script subdomain API.
- Cloudflare PR-preview cleanup now uses Wrangler 4.142.0's supported non-interactive `--skip-confirmation` flag instead of the unsupported `--force`; CI explicitly requires the supported flag and rejects `--force`, and a real merged-PR close event successfully deleted the preview without disturbing the stable development Worker.
- Dependency coherence is CI-enforced: exact pins, manifest/lock parity, React/ReactDOM pairing, React type-line compatibility and Supabase SSR peer compatibility.
- Current pinned runtime stack includes Next.js 16.3.6, `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.117.1.
- Production runtime smoke verifies the complete approved header baseline, including `Permissions-Policy`, HSTS and suppression of `X-Powered-By`.

## Latest verified implementation checkpoint
- Commit `094afe1fefd39ee790cc667549198418f932946c` — fixed Cloudflare PR-preview cleanup for pinned Wrangler 4.142.0 by replacing unsupported `--force` with `--skip-confirmation` and adding CI guards that require the supported non-interactive flag.
- PR #85 CI #275: PASS across the complete Nivedge verification chain, including the atomic reconciliation persistence-command suite, project isolation, TypeScript, production build and runtime smoke.
- PR #85 Cloudflare Preview #119: PASS for Worker build, preview publication and `/healthz` probe at `https://pr-85-nivedge.jagtapsumit192005.workers.dev`.
- PR #85 close-event Cloudflare Preview #120 cleanup: PASS; the merged PR preview was deleted successfully using the corrected Wrangler cleanup command.
- Main CI #276: PASS on the merged cleanup fix.
- Cloudflare Development #29: PASS for the merged commit, stable Worker deployment, workers.dev route enablement and development `/healthz` probe.
- The cleanup fix changes deployment hygiene only: no application domain behavior, broker execution logic, Supabase/database state, live-order activation, automatic retry/resubmission or PlaceAI code/data was changed.
- Preceding checkpoint: atomic reconciliation persistence-command contract `68e24545fb20e4bcc3a6644aa1f5eeabedfe3082`.

## Database state and isolation boundary
The Supabase project ref previously recorded for Nivedge, `cnpsvfpcxbrygynihlxs`, is no longer a clean Nivedge baseline. A live re-audit on 2026-09-26 found PlaceAI schema/data/migration artifacts in that project.

Therefore:
- do not apply Nivedge M001 or any Nivedge DDL to `cnpsvfpcxbrygynihlxs`;
- do not modify/delete the existing PlaceAI data while resolving Nivedge;
- keep PlaceAI and Nivedge as separate persistence environments;
- Nivedge database work is blocked until a dedicated Nivedge Supabase project is confirmed or created through the approved ownership/cost process;
- issue #16 tracks this production-blocking isolation requirement.

## Still blocked / deferred
- Nivedge persistence/M001 rehearsal until issue #16 is resolved and a dedicated Nivedge Supabase environment is confirmed.
- Production M001 apply until non-production rehearsal/promotion evidence exists.
- Primary sign-in provider UX until actual enabled Supabase Auth methods are verified/frozen on the correct Nivedge project.
- Real broker credentials, provider HTTP clients and live-order activation until partnership/legal/deployment controls are satisfied.
- Final expert-publication/fee legal structure, market-data redistribution rights, official logo/final legal copy.
- Final production-domain browser/console/network/screenshot acceptance remains deferred; the Cloudflare workers.dev target is a verified development endpoint, not a production-domain approval.
- `main` remains unprotected on the current private-repository plan; issue #8 tracks this limitation.
