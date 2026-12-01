# Zerodha user-scoped Option Chain snapshot v0.1

## Purpose

This checkpoint adds an authenticated, read-only Option Chain snapshot to the Development broker workspace without turning Zerodha data into a platform-wide market-data feed.

The flow is deliberately user-scoped: it requires the existing approved Development account, a connected Zerodha session, and fresh AAL2/TOTP evidence.

## Provider flow

For NIFTY, BANKNIFTY and FINNIFTY:

1. read the bounded daily NFO instrument master through the existing encrypted broker session;
2. validate paired CE/PE contracts and choose an exact requested expiry or the nearest currently listed non-expired expiry;
3. request the reviewed index spot instrument;
4. select at most 31 strikes nearest to spot;
5. request those CE/PE instruments in one bounded full-quote call;
6. normalize bid, ask, LTP, volume and open interest through the provider-neutral Option Chain contract.

No polling loop is introduced.

## Evidence boundary

The resulting snapshot is explicitly `partial_or_unknown` coverage. The 31-strike window is not evidence of a complete exchange chain.

Therefore NIVEDGE does not derive chain-wide PCR or Max Pain from this snapshot.

Kite full quotes do not provide IV or Greeks in this flow, so IV, delta, gamma, theta and vega stay unavailable rather than being estimated.

The conservative Option Chain observation timestamp is the oldest quote timestamp in the bounded snapshot, so stale evidence cannot be made fresher by a newer request timestamp.

## Security and account boundary

The snapshot requires:

- fresh AAL2/TOTP;
- an active user-owned Zerodha read connection;
- the encrypted server-side broker credential;
- a provider profile/account match before market-data reads.

The browser never receives the Zerodha API key, API secret or raw broker access token.

Instrument-master storage remains bounded ephemeral Edge memory. Option Chain responses are not persisted by this flow.

## Execution boundary

This checkpoint adds no order endpoint, order encoder invocation, modification, cancellation, automatic exit or broker execution permission.

Every response carries `orderSubmission: "disabled"`.

Live broker execution remains disabled.

## Production boundary

This does not close the external market-data/broker approval gate.

The feature is a connection-gated Development capability for the connected user's broker data. Public or platform-wide real-time Option Chain distribution remains blocked until the required market-data rights, provider approval and production operating model are explicitly approved.

## Verification

The existing Zerodha read-only control-plane test now covers:

- NFO CE/PE contract discovery;
- exact/nearest expiry selection;
- reviewed index spot mapping;
- nearest-strike bounding;
- paired quote normalization;
- bid/ask/OI projection;
- rejection of unexpected quote keys;
- fresh-AAL2 and broker-account binding source contracts;
- explicit partial coverage;
- UI boundary language;
- continued absence of live-order capability.
