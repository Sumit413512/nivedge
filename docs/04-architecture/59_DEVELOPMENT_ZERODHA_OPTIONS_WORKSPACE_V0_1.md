# Development Zerodha Options workspace v0.1

## Purpose

This checkpoint reuses the validated user-scoped Zerodha Option Chain snapshot inside NIVEDGE's existing Options workspace for approved Development accounts.

It does **not** connect the public `/options` route to broker data. Public Options remains fail-closed until NIVEDGE has the required production market-data entitlement, display/redistribution rights and approved provider adapter.

## Protected flow

`/development/options` requires:

1. an approved Development account;
2. a verified NIVEDGE session;
3. a configured Zerodha read-only control plane;
4. an active user-owned Zerodha connection;
5. fresh TOTP/AAL2 evidence;
6. a validated `option-chain` Edge response.

The route accepts the existing NIFTY, BANKNIFTY and FINNIFTY instrument context plus an optional exact expiry.

## Freshness

The Development route applies a separate strict freshness policy after the Edge response is validated:

- maximum age: 30 seconds;
- maximum future skew: 5 seconds;
- policy reference: `development-zerodha-option-chain-v1`.

A stale or future-dated snapshot is not projected into the live Options table. The broker can remain connected while market data fails closed to unavailable.

## Workspace projection

Fresh snapshots are projected through the existing provider-neutral `FreshOptionChainPermit` and `createOptionsWorkspaceFromFreshChain` boundary.

Because the Zerodha snapshot is a bounded nearest-strike window rather than verified complete-chain evidence:

- PCR remains unavailable;
- Max Pain remains unavailable;
- unavailable IV and Greeks remain null;
- no completeness evidence is synthesized.

The shared Options component now accepts route overrides so Development underlying tabs remain inside `/development/options`, while public defaults remain `/options` and `/brokers`.

## Security and privacy boundary

The browser never receives Zerodha API credentials or a raw broker access token.

The Next.js server transports the already-verified NIVEDGE session token only to the protected broker Edge Function. Broker identity and snapshot shape are revalidated before the workspace receives data.

No Option Chain response is persisted by this route.

## Execution boundary

This workspace performs no:

- broker order submission;
- modification or cancellation;
- automatic exit;
- polling loop;
- retry loop;
- Research publication.

Live broker execution remains disabled.

## Public-route isolation

The public `src/app/options/page.tsx` continues to call only `readOptionsWorkspace()`, whose current production projection is deliberately disconnected.

It does not import the Zerodha Edge transport, broker credentials, Development account helpers or the user-scoped snapshot parser.

## Verification

Executable coverage proves:

- 30-second freshness and 5-second future-skew behavior;
- fresh broker snapshots project into the existing Options model;
- stale/future snapshots clear market values while preserving broker-connected state;
- partial snapshots never unlock PCR or Max Pain;
- public Options stays provider-isolated;
- shared navigation preserves public defaults while supporting the protected Development path;
- no live-order surface is introduced.
