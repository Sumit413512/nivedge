# ADR-002 — Separate broker provenance, analytics and regulatory performance verification

Status: ACCEPTED
Date: 2026-09-04

## Context
Nivedge's core value is evidence-backed trading intelligence. A generic “verified” badge would conflate fundamentally different claims and create user/compliance risk.

## Decision
Every material performance/evidence surface must model these layers independently:

1. **Source provenance** — source data exists and its origin/coverage can be identified.
2. **Broker execution reconciled** — eligible broker order/trade/fill evidence has been normalized and reconciled.
3. **Nivedge analytics computed** — a versioned calculation produced metrics from a defined evidence set.
4. **Regulatory performance verification** — an applicable external/regulatory verification status, such as PaRRVA where permitted/required.

Layer 2 or 3 must never be rendered or described as Layer 4.

Separately, every result carries an execution mode: `live`, `paper`, `simulation`, or `backtest` where supported. These modes never merge silently.

## Consequences
- Evidence Passport UI shows layer, coverage, methodology and time window.
- Metric database records include calculation version/input evidence set.
- Public display policy is independent from metric computation.
- Verification coverage is quantitative; incomplete source history remains visibly incomplete.
- Export/share surfaces retain the same labels as in-product views.
