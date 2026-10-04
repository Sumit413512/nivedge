# Paper Execution Friction Policy v0.1

Date: 2026-10-04  
Gate: 4 — Development Foundation  
Roadmap stage: 4 — Paper trading engine  
Status: Pure simulation policy; not yet wired into entry/exit fill generation.

## Purpose

This slice centralizes paper-trading execution friction so later simulated fills and net P&L can use one tested policy instead of duplicating arithmetic.

It models two separate concepts:

1. adverse slippage;
2. explicit simulated charges.

It does not claim to reproduce any real broker, exchange, statutory or tax schedule.

## Why this is separate

Entry/exit quote policies currently determine whether a paper fill is eligible and which observed side of the book applies.

Execution friction is a different concern.

Keeping it separate makes it possible to:

- change paper cost assumptions without changing provider logic;
- disclose the exact policy used;
- compare zero-friction and non-zero-friction simulations;
- keep broker-specific/statutory charge schedules out until they are explicitly modeled and verified;
- reuse the same friction logic across Indian options, equities and later markets.

## Policy

`PaperExecutionFrictionPolicy` contains:

- `policyReference`;
- `entrySlippageBps`;
- `exitSlippageBps`;
- `fixedChargePerOrder`;
- `turnoverChargeBps`;
- explicit human-readable assumptions.

100 basis points = 1%.

Slippage must be below 10,000 basis points.

## Adverse slippage rule

The policy is intentionally adverse to the simulated trader.

For buy fills:

`simulatedPrice = observedPrice * (1 + slippageBps / 10000)`

For sell fills:

`simulatedPrice = observedPrice * (1 - slippageBps / 10000)`

Therefore:

- long entry buy moves higher;
- long exit sell moves lower;
- short entry sell moves lower;
- short exit buy moves higher.

This keeps slippage from accidentally improving paper results.

## Simulated charges

The charge model in v0.1 is deliberately generic:

`fixedChargePerOrder + turnover * turnoverChargeBps / 10000`

where turnover is:

`simulatedPrice * quantity`

These are simulation assumptions only.

They are not labelled as:

- Zerodha charges;
- Upstox charges;
- Dhan charges;
- STT;
- GST;
- exchange transaction charges;
- stamp duty;
- SEBI charges;
- or any other real statutory schedule.

A later market/broker-specific policy may model those only after explicit verification.

## Result model

`calculatePaperExecutionFriction` returns:

- policy reference;
- phase;
- side;
- quantity;
- observed price;
- applied slippage;
- simulated price;
- turnover;
- slippage cost;
- fixed simulated charge;
- turnover simulated charge;
- total simulated charges;
- total execution friction;
- disclosed assumptions.

## Financial interpretation

Slippage changes the simulated fill price.

Therefore a later net-P&L calculation must not subtract slippage twice.

When this policy is integrated into fill generation:

- realized/unrealized P&L will already reflect the slippage-adjusted fill price;
- only explicit simulated charges should be deducted separately from gross P&L.

That integration is intentionally not enabled in this slice.

## Precision

The project currently represents canonical prices and quantities with JavaScript numbers.

This policy keeps the same numeric contract to avoid introducing a competing money representation in one isolated module.

It validates finite ranges and detects numeric overflow.

Display rounding and any future market/tick-size rounding remain separate responsibilities.

## Side-effect boundary

This module performs no:

- market-data read;
- provider HTTP;
- repository lookup;
- compare-and-set;
- database write;
- Supabase call;
- broker call;
- timer;
- polling;
- randomization;
- current-time lookup.

It is a deterministic pure calculation.

## Security and isolation

No PlaceAI resource is referenced.

Issue #16 remains authoritative for durable NIVEDGE persistence.

## Verification

Automated coverage checks:

- long-entry buy adverse slippage;
- long-exit sell adverse slippage;
- short-entry sell adverse slippage;
- short-exit buy adverse slippage;
- deterministic fixed and turnover charges;
- zero-friction policy;
- invalid negative costs;
- invalid >=100% slippage;
- invalid quantity/price;
- assumption normalization and deduplication;
- source guards against provider/database/broker/timer/random behavior.

The full NIVEDGE CI chain must also pass existing execution safeguards, paper-trading tests, project isolation, TypeScript, production build and runtime smoke before merge.
