# NIVEDGE Public Option Chain Runtime Gate v0.1

Date: 2026-12-06  
Scope: public `/options` market-data activation seam; no provider transport activated

## Purpose

The public NIVEDGE Options route must not be changed from “disconnected” directly to an arbitrary broker/provider call when production Indian market data becomes available.

This gate makes the activation path explicit:

`/options -> public runtime -> reviewed registry -> public_product entitlement -> one reviewed provider -> freshness/completeness -> workspace projection`

The current default runtime remains unconfigured, so the public route still shows honest unavailable states.

## Public-only usage surface

`readPublicOptionsWorkspace` does not accept a caller-selected usage surface.

It always resolves the provider registry with:

`usageSurface: "public_product"`

The provider-registration contract therefore requires:

`marketDataRightsScope: "platform_redistribution"`

before provider I/O.

An account-private broker registration cannot be passed through this public route by changing route parameters or a function argument.

## Runtime states

The public runtime exposes:

- `market_data_provider_unconfigured`;
- `market_data_unavailable`;
- `market_data_stale`;
- `market_data_future`;
- `fresh`.

For every non-fresh state, the route receives a disconnected workspace model with:

- no underlying price;
- no fabricated option premiums;
- no fabricated Greeks/OI/IV;
- no broker-connected claim.

A fresh result can project the already-validated provider snapshot through the existing Option Chain read model.

## Provider errors and fallback

Provider transport exceptions propagate to the server boundary for diagnostics.

The runtime does not:

- retry a different provider;
- silently change provenance;
- convert provider errors into fake data;
- downgrade a private-rights failure into a public read.

Registry orchestration remains explicit and no-fallback.

## Current default

`createPublicOptionsRuntime()` returns `unconfigured` with issue #7 as the blocker reference.

No production vendor implementation, provider credential, API URL or WebSocket is present in this gate.

## Zerodha/private development separation

The existing development Zerodha Option Chain remains:

- user/account scoped;
- partial/unknown coverage;
- development-only;
- no persistence;
- no live order submission;
- explicitly not a platform-wide licensed market feed.

The public route imports neither the Zerodha edge adapter nor the user-scoped Option Chain adapter.

## Explicit non-goals

This contract performs no:

- vendor HTTP/WebSocket connection;
- provider credential lookup;
- Supabase/database read or write;
- market-data purchase;
- broker connection;
- order submission;
- provider fallback;
- timer/polling loop.

## Verification

`scripts/test-public-options-runtime.mjs` verifies:

- current default runtime stays unconfigured and disconnected;
- no provider I/O occurs while unconfigured;
- account-private rights are rejected before provider I/O;
- platform-redistribution rights can project one fresh registered snapshot;
- provider acknowledgement is not relevant to this read-only market path;
- unavailable, stale and future observations return disconnected models;
- public route is wired through the runtime seam;
- the runtime hard-codes `public_product`;
- the runtime source owns no transport, database or broker-execution side effects.

Existing Options and Zerodha preview regressions additionally verify the public/private route separation.
