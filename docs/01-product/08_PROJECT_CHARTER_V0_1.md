# Nivedge Project Charter v0.2

Last updated: 2026-12-01

## Purpose
Build an India-first trading research, evidence and paper-decision platform that can later connect to approved broker execution pathways while keeping evidence quality and uncertainty visible before a trader acts.

## Authoritative product definition
NIVEDGE is being built as a market research and paper-trading terminal with an evidence-first workflow: Markets → Instrument/Option Chain → Chart & Plan → Research → Paper Trades/Journal.

The architecture also contains provider-neutral broker/execution safety and reconciliation foundations for a future approved live pathway. Those foundations do not mean live broker execution, licensed production market data or regulatory performance verification are active today.

## Problem statement
Retail traders commonly evaluate ideas using screenshots, self-reported returns, selective examples, unqualified social proof or results that ignore execution quality/slippage. Research providers also need a structured way to preserve provenance without collapsing broker evidence, simulation and regulatory performance verification into one misleading label.

## Primary actors
- Trader: evaluates evidence, plans paper trades, reviews outcomes and—only in a future approved live path—explicitly confirms broker orders.
- Expert / research provider: publishes permitted research/opportunities with reviewed provenance and regulatory eligibility.
- Compliance / operations reviewer: manages regulatory identity, disclosures, complaints, evidence classifications and publication permissions.
- Platform administrator: operates integrations, security controls, incident response, data lifecycle and product configuration.

## Business objective
Create a trusted decision layer between market research and any future broker execution. Monetization must not create incentives to hide risk, fabricate verification or encourage excess trading.

## User outcomes
1. Understand what evidence supports an opportunity.
2. Distinguish source evidence, paper/simulation/backtest data and any future broker-derived records.
3. Compare research using transparent risk/evidence dimensions rather than opaque hype.
4. Stress-test execution assumptions before acting.
5. Plan and review paper trades without risking capital.
6. If/when an approved live path exists, execute only through the user's broker account with explicit confirmation and reviewed safety/reconciliation controls.

## In scope
- research/expert identity and regulatory-status records;
- evidence provenance and versioned opportunity records;
- Markets/Options/Research/Paper Trades workflow;
- normalized analytics and stress testing;
- paper-trading portfolios/journal;
- broker connection/execution domain foundations kept inactive until provider approval;
- audit trails, consent evidence, disclosures, complaints and compliance operations;
- public methodology, verification and Trust & Account Safety explanations.

## Out of scope for MVP unless separately approved
- discretionary portfolio management;
- expert-controlled order placement in user accounts;
- hidden/automatic copy trading;
- fabricated/self-certified "SEBI verified" performance labels;
- opaque probability guarantees;
- unregulated actionable Indian-securities experts;
- custody of client funds/securities;
- proprietary market-data redistribution without contractual rights;
- activating live execution merely because provider-neutral code exists.

## Platform baseline
- GitHub: canonical source history.
- Cloudflare Workers: verified PR-preview and stable development hosting path.
- Supabase: dedicated NIVEDGE Development PostgreSQL/Auth backend; production environment still requires explicit designation.
- Gmail: human/business operations only unless a transactional provider decision changes this.
- Vercel: protected pre-launch host for the acquired `nivedge.net` custom domain and current production-hosting candidate; not production-accepted.
- Production hosting acceptance, licensed market-data source, production Auth/persistence and production broker/API path: not yet accepted.

## Quality bar
No release is complete at compile, push, deployment or page-load success. Production acceptance requires live-route testing, console/network/runtime review, responsive/accessibility inspection, security verification, provider/data rights, recovery evidence, regression and documented acceptance tied to the exact production environment.

## External decisions still required
- final Indian securities regulatory operating model and qualified counsel/compliance sign-off;
- expert eligibility/content taxonomy;
- approved production broker integrations and contractual API/static-IP/algo capabilities;
- licensed market-data source/display/redistribution rights;
- explicit production hosting and Auth/persistence environment;
- transactional email provider and sender/domain;
- production DNS/canonical-domain acceptance;
- final production monitoring/on-call ownership.

## Charter decision
Approved as the working Gate 4 charter. Development evidence may advance independently, but external legal/provider/production decisions remain explicit blockers and are never inferred from implementation progress.
