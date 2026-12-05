# NIVEDGE Option Chain Market-Data Entitlement Contract v0.1

Date: 2026-12-06  
Scope: provider-registration and runtime-usage boundary; no live provider activation

## Purpose

NIVEDGE has two materially different Indian market-data use cases:

1. **platform/public product data** displayed to NIVEDGE users generally;
2. **verified account-private data** returned by a broker or provider session belonging to one specific customer.

Those use cases require different rights. A technically valid API response is not evidence that NIVEDGE may redistribute that data across its public product.

This contract makes that distinction executable in the Option Chain provider registry.

## Rights scopes

Every enabled reviewed Option Chain provider registration now declares exactly one rights scope:

- `platform_redistribution`
- `account_private_only`

The rights scope is paired with:

- a bounded `marketDataRightsReference`;
- a bounded compliance-review reference;
- explicit allowed runtime environments;
- the existing provider capability and coverage evidence.

The references are review/audit metadata only. They are not credentials, API keys, tokens or authorization grants.

## Runtime usage surfaces

Every provider selection also declares exactly one usage surface:

- `public_product`
- `verified_account_private`

### Public product

A `public_product` binding fails closed unless the reviewed registration has
`platform_redistribution` rights.

This prevents user-scoped broker feeds from being silently reused as NIVEDGE's public Option Chain feed.

### Verified account private

A `verified_account_private` binding may use either:

- `account_private_only`; or
- `platform_redistribution`.

The surrounding application still has to enforce the user's authenticated account/session boundary. This registry contract does not replace Auth or RLS.

## Current product mapping

### Public Indian Option Chain

The public `/options` route remains disconnected until a reviewed provider registration exists with:

- licensed/authorized Indian market data;
- explicit platform display/redistribution rights;
- approved runtime environment;
- approved capability/coverage semantics;
- provider implementation and production configuration.

### User-scoped broker data

The existing Zerodha development Option Chain preview remains private to the connected, verified development account.

It is intentionally not registered as NIVEDGE's platform-wide public market feed.

### External chart context

TradingView/external chart rendering remains a separate context surface. Chart values are not copied into NIVEDGE quote, depth, fill, P&L or Option Chain records.

## Separation from provider capability

Rights scope and technical capability are independent.

A provider may technically support complete strike coverage but still be legally/commercially restricted to account-private use. Conversely, platform redistribution rights do not prove complete strike coverage.

The existing reviewed capability contract continues to control:

- supported underlyings;
- complete-vs-partial coverage;
- completeness evidence;
- chain-wide metric eligibility.

## Fail-closed rules

Binding fails before provider I/O when:

- registration is disabled;
- provider identity does not match;
- runtime environment is not allowed;
- usage surface is unsupported;
- rights scope is unsupported;
- public usage is requested with only account-private rights.

Provider unavailability never triggers an automatic fallback to a second provider.

## Explicit non-goals

This contract performs no:

- HTTP/WebSocket provider connection;
- market-data vendor selection;
- credential provisioning;
- paid subscription;
- database write;
- Supabase call;
- public Indian market-data activation;
- broker order submission;
- automatic provider fallback.

Issue #7 remains the production authority for actual broker agreements, exchange/vendor data rights and production deployment approval.

## Verification

The existing provider-registration and provider-registry regressions now verify:

- versioned rights-scope validation;
- platform-redistribution public binding;
- account-private public-binding rejection before provider I/O;
- account-private verified-account binding;
- rights/compliance provenance retained through registered reads;
- runtime-environment gating;
- provider identity binding;
- disabled provider fail-before-read;
- explicit selection with no default/fallback provider.
