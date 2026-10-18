# Gate 4 Implementation Baseline — 2026-10-03

This file retains the historical PR #105 implementation baseline. For current work, use [CURRENT_WORKING_CHECKPOINT.md](CURRENT_WORKING_CHECKPOINT.md), which records subsequent Options/Paper Trading/security work and exact verified CI/deployment commits. The older CI, tooling and preview observations below do not describe today's deployment state.

Date: 2026-10-03  
Status: IN PROGRESS — controlled implementation foundation  
Current implementation slice: Stage 4 paper trading domain foundation  
Verified implementation checkpoint: `41fdcc2c8b71982bbfbedb6751e2f753f8105457`

## Verification

- PR #105 GitHub Actions CI #348: PASS.
- PR #105 Cloudflare Preview #192: PASS.
- Cloudflare preview health: PASS.
- Browser QA: PASS at desktop 1440×900 and mobile 390×844.
- Vercel preview is unavailable because the connected project exceeded its daily deployment quota; Cloudflare is the verified preview path.

## What is actually implemented

### Identity and authorization

- Request-scoped Supabase SSR refresh uses verified claims rather than treating browser session state as an authorization source.
- Resource/capability authorization denies by default.
- High-risk live execution confirmation requires fresh AAL2/TOTP under the current policy.
- Account-security and TOTP adapters remain unmounted from production account routes until the dedicated NIVEDGE Auth environment is verified.
- Session revocation remains explicit and scoped.

### Database isolation and change control

- The previously recorded Supabase project is contaminated with PlaceAI artifacts and must not be used for NIVEDGE.
- Issue #16 blocks NIVEDGE persistence work until a dedicated NIVEDGE-only Supabase environment is confirmed.
- M001 remains draft-only.
- No NIVEDGE application migration has been promoted to the contaminated project.
- Project-isolation tests continue to reject the known PlaceAI-associated project reference.

### Trader product foundation

- The live product shell is India-first and options-first.
- Primary trader navigation uses familiar language: Trade, Options, Brokers, Experts, Learn.
- `/trader` provides the main workspace with market context, trade setups, setup details, paper planning, session watchlist, paper-position boundary and journal/timeline.
- `/options` provides the Indian Option Chain foundation for NIFTY, BANKNIFTY and FINNIFTY.
- Market prices remain unavailable when no approved market feed is connected; production routes do not synthesize sample quotes.
- Mobile and desktop browser QA has verified the current shell without page-level horizontal overflow.

### Paper-plan and paper-trading domain

- Paper plans remain explicitly separate from fills and live broker execution.
- `createPaperTradePlan` is now the single source of truth for:
  - intended-entry validation;
  - direction-aware stop-loss and target rules;
  - quantity validation;
  - notional;
  - risk amount;
  - reward amount;
  - risk/reward.
- The trader UI reuses this domain calculation instead of duplicating financial arithmetic in React.
- Paper Follow now has validated request creation and an explicit `draft -> awaiting_market_data` transition.
- Simulated fill evidence requires:
  - `executionMode: "paper"`;
  - whole positive quantity;
  - versioned methodology;
  - market-data source reference;
  - timezone-aware reference/fill timestamps;
  - reference-before-fill chronology;
  - normalized assumptions.
- A pure paper-position lifecycle now supports:
  - open from validated paper fill evidence;
  - exact request/opportunity/instrument/direction/quantity binding;
  - long and short mark-to-market P&L;
  - stop-loss/target trigger observation;
  - explicit full-position close;
  - realized P&L and percentage return;
  - runtime revalidation of stored request/position/fill snapshots;
  - stale entry/exit market-reference rejection.
- Stop or target crossing does not automatically create an exit fill. A separate simulated closing fill is still required.

### Broker/live execution safety

- Real broker execution remains disabled.
- No broker credential is stored in presentation code.
- No provider HTTP client is activated for live order submission.
- Submission, reconciliation, kill-control, provider-readiness, compatibility, work scheduling, leases/fencing, persistence commands and persistence-adapter result contracts remain pure/non-executable safety foundations.
- Ambiguous live submission remains non-retry-safe until reconciliation.
- Automatic live resubmission remains forbidden.

### Deployment

- Cloudflare Workers is the verified development deployment target.
- Pull requests receive isolated Cloudflare previews.
- `main` deploys to the stable `nivedge` workers.dev development Worker.
- Health probing uses `/healthz`.
- GitHub CI runs domain/safety tests, project isolation, TypeScript, production build and runtime smoke.

## Current limits

- No durable paper account, simulated order, paper position or journal persistence exists yet.
- No approved market-data feed is connected.
- No real broker connection is active.
- No live trading is active.
- No production Supabase schema has been approved for NIVEDGE.
- No final legal/compliance sign-off exists for production live execution or public performance claims.
- `main` remains unprotected; issue #8 tracks repository ruleset limitations.
- A formal lint command/config is not currently wired into `package.json`; TypeScript, targeted tests, build and runtime smoke are the current automated code-quality gates.

## Next highest-value work

1. Preserve issue #16 database isolation; do not create paper persistence on an unverified Supabase project.
2. Continue Stage 4 with persistence-neutral paper account/order/position repository contracts and transaction semantics that can later map safely onto a dedicated database.
3. Add a linting gate as an isolated engineering-hardening change rather than mixing tooling dependencies into paper-domain logic.
4. Once a dedicated NIVEDGE database exists, design/rehearse paper-trading persistence and RLS before enabling durable user data.

## Promotion rule

Gate 4 remains IN PROGRESS. Source code, CI or a healthy preview alone do not complete the gate. Persistence/RLS rehearsal, dedicated environment verification, security negative tests, market-data/provider readiness and production acceptance remain required where applicable.
