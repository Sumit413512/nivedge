# Nivedge Project Charter v0.1

## Purpose
Build an India-first, broker-connected trading intelligence and expert marketplace that makes evidence quality visible before a trader chooses to follow or execute an opportunity.

## Authoritative product definition
Nivedge verifies real trade performance from broker execution data and enables traders to discover, compare, stress-test, paper-follow, and selectively execute evidence-backed trading opportunities through their own broker accounts.

## Problem statement
Retail traders commonly evaluate trading ideas using screenshots, self-reported returns, selective examples, unqualified social proof, or results that ignore execution quality and slippage. Experts lack a standardized way to prove provenance without collapsing broker evidence, simulation, and regulatory performance verification into one misleading label.

## Primary actors
- Trader: evaluates evidence, links a broker, paper-follows, and explicitly confirms live orders.
- Expert / research provider: publishes permitted opportunities and connects eligible broker evidence.
- Compliance / operations reviewer: verifies regulatory identity, disclosures, complaints, evidence classifications, and publication permissions.
- Platform administrator: operates integrations, security controls, incident response, data lifecycle, and product configuration.

## Business objective
Create a trusted decision layer between trading research and broker execution. Monetization must not create incentives to hide risk, fabricate verification, or encourage excess trading.

## User outcomes
1. Understand what evidence supports an opportunity.
2. Distinguish broker-derived history from paper/simulation/backtest data and from regulator-authorized performance verification.
3. Compare experts using transparent risk and evidence dimensions rather than a single marketing score.
4. Stress-test execution assumptions before following.
5. Paper-follow without risking capital.
6. Execute only through the user's broker account with explicit user confirmation in MVP.

## In scope
- expert identity and regulatory-status records;
- evidence provenance and versioned opportunity records;
- broker account linking through approved broker integrations;
- execution-derived trade/fill evidence;
- normalized analytics and stress testing;
- paper-follow portfolios;
- explicit-confirmation live execution flows;
- audit trails, consent evidence, disclosures, complaints and compliance operations;
- public methodology, verification and security explanations.

## Out of scope for MVP unless separately approved
- discretionary portfolio management;
- expert-controlled order placement in user accounts;
- hidden or automatic copy trading;
- fabricated or self-certified 'SEBI verified' performance labels;
- opaque probability guarantees;
- unregulated actionable Indian-securities experts;
- custody of client funds or securities;
- proprietary market-data redistribution without contractual rights.

## Platform baseline
- GitHub: canonical source control.
- Vercel: canonical web deployment/hosting.
- Supabase: PostgreSQL/Auth/Storage backend platform.
- Gmail: human/business operations only unless a transactional provider decision changes this.
- Cloudflare: excluded from active architecture.

## Quality bar
No release is complete at compile, push, deployment, or page-load success. Production acceptance requires live-route testing, console/network review, responsive screenshot inspection, accessibility checks, security verification, regression and documented evidence.

## External decisions still required
- final Indian securities regulatory operating model and counsel sign-off;
- expert eligibility/content taxonomy;
- approved initial broker integrations and contractual API capabilities;
- market-data source/redistribution rights;
- transactional email provider and sender domain;
- production custom domain;
- official logo and final brand assets.

## Charter decision
Approved as the working product charter for Gate 1. External legal/commercial decisions remain explicit production blockers, not assumptions.