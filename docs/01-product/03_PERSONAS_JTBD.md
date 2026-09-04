# Nivedge Personas and Jobs-to-be-Done — v0.1

These are product-design personas inferred directly from the approved definition; they are not demographic marketing claims.

## Persona A — Evidence-seeking trader
Context: already has a brokerage account and sees many calls/experts online, but does not trust screenshots or headline win rates.

JTBD:
- When I consider following an expert, help me see what portion of the record comes from broker executions and what is simulated/self-reported.
- When two experts look similar, help me compare risk, sample quality, recency and execution sensitivity on the same basis.
- Before I commit capital, let me see how the idea changes with my likely costs/slippage and try it in paper mode.
- When I choose to act, let me review the final broker order and confirm it myself.
- After the trade, show what actually filled and how it differed from the opportunity assumptions.

Anxieties:
- fake P&L;
- cherry-picked history;
- stale entry price;
- hidden drawdown;
- exaggerated probabilities;
- accidental order placement;
- broker credential theft.

## Persona B — Regulated expert / research entity
Context: wants distribution and reputation but operates under SEBI research/disclosure/performance rules.

JTBD:
- Prove who I am and keep my regulatory identity current.
- Publish research with durable timestamps/versioning and required disclosures.
- Build a history from verifiable source evidence instead of screenshots.
- Understand which performance metrics may be shown publicly and which require regulatory verification.
- See subscriber engagement without gaining access to trader brokerage credentials or discretionary control.

## Persona C — Compliance reviewer
JTBD:
- Verify expert eligibility before publication privileges are enabled.
- Audit the exact research/opportunity version a client saw.
- Verify disclosures/consents and performance-claim evidence.
- Suspend content/accounts quickly while preserving evidence.
- Investigate complaints, incidents and broker-execution discrepancies.

## Persona D — Platform operator / broker integration engineer
JTBD:
- Add brokers behind a consistent capability contract.
- Avoid duplicate/ambiguous orders.
- Reconcile missed webhooks using broker books.
- Rotate/revoke tokens safely.
- Observe provider-specific errors without exposing secrets.
