# Zerodha verified option paper planning v0.1

## Purpose

This checkpoint connects the Development Zerodha Option Chain to NIVEDGE's existing verified derivative paper planner without introducing a second broker lookup or any live-order capability.

The previous flow could carry a fresh user-scoped option LTP into the paper planner as an editable reference. This checkpoint additionally carries the exact Kite contract metadata that was already selected from the daily NFO instrument master: trading symbol, instrument token, exchange token, expiry, strike, tick size, lot size, instrument type and segment.

## Data flow

For a selected NIFTY, BANKNIFTY or FINNIFTY call/put:

1. the broker Edge Function reads the bounded NFO instrument master;
2. it selects at most 31 paired CE/PE strikes around spot;
3. it requests the same selected instruments in one bounded full-quote call;
4. the response includes both the provider-neutral Option Chain observation and the already-selected broker-specific contract metadata;
5. the server parser validates CE/PE identity, NFO/NFO-OPT segment, exact expiry and strike alignment, pair lot/tick agreement and unique instrument identities;
6. the existing 30-second user-scoped freshness boundary validates the market observation;
7. only when the fresh LTP and exact contract metadata agree does the Development Trader use the verified derivative planner.

No additional Zerodha instrument-master or quote request is introduced by the paper-planning upgrade.

## Staged rollout and fallback

Contract metadata is optional at the application parser boundary.

This is intentional so an application deployment can coexist briefly with an older broker Edge Function during rollout. If a fresh Option Chain snapshot has an LTP but no verified contract metadata, NIVEDGE keeps the existing manual paper planner and labels the limitation.

If contract metadata is present but malformed, duplicated, mismatched to the selected strike/expiry/side, or inconsistent between the CE and PE pair, the broker snapshot is rejected or the verified-planner upgrade fails closed.

## Paper-risk boundary

The verified derivative planner reuses the existing broker derivative paper-draft domain.

It uses:

- actual Kite lot size to convert lots into contract units;
- actual Kite tick size to validate entry, stop and target inputs;
- the fresh Zerodha LTP only as an editable starting reference;
- the existing shared paper-risk arithmetic for stop risk, target reward and estimated costs.

The planner does not claim broker margin, SPAN exposure, option maximum loss, delta exposure, executable buying power or a guaranteed fill.

The displayed broker reference keeps its source label, observation timestamp and snapshot age. It remains a reference, not an execution record.

## Persistence boundary

Saved derivative drafts remain browser-session state.

The draft stores the validated contract metadata snapshot plus the user's hypothetical plan inputs. It does not store a broker fill, live position or account performance record.

The existing Paper Trades review path remains the destination for these session derivative drafts.

## Execution boundary

This checkpoint adds no:

- order placement;
- order modification;
- order cancellation;
- automatic entry or exit;
- background Option Chain polling;
- broker margin reservation;
- execution confirmation.

Live broker order submission remains disabled.

## Public-product boundary

Public `/options` and `/trader` remain independent of private user-scoped Zerodha data.

The verified contract path is limited to the approved Development broker workflow until market-data rights, provider approval and the production operating model are explicitly approved.

## Verification

Automated checks cover:

- contract metadata reuse from the same selected CE/PE pairs;
- parser validation of CE/PE, expiry, strike, segment, lot size and tick size;
- unique instrument/token enforcement;
- exact fresh LTP + contract agreement before planner upgrade;
- fallback when staged snapshots lack contract metadata;
- rejection of mismatched contract metadata;
- reuse of the shared verified derivative planner in both broker and Trader workspaces;
- price source/time disclosure;
- session-only derivative drafts;
- continued absence of order and polling surfaces.
