# Zerodha option draft reference evidence v0.1

## Purpose

This checkpoint preserves the broker-reference context used to prepare a Zerodha-backed option paper draft after the user moves from Trader into Paper Trades.

The existing manual paper-draft schema remains unchanged. Instead, NIVEDGE stores a separate browser-session evidence sidecar keyed to the exact manual draft identity.

The sidecar is review context only. It is not a fill, executable quote, order, broker position, account-history record or performance record.

## Evidence captured

When a manual option draft is saved with a matching validated broker reference, the sidecar retains:

- the exact NFO instrument label;
- reference LTP;
- verified lot size;
- verified tick size;
- broker/source label;
- market observation timestamp;
- snapshot age at the time the reference was loaded;
- the freshness policy reference;
- the time the reference evidence was attached to the draft.

The underlying manual draft continues to contain only the user's hypothetical plan inputs.

## Validation boundary

Reference evidence is displayed only when it still matches the saved draft.

The sidecar must have the same:

- underlying;
- expiry;
- strike;
- call/put side;
- draft key.

The saved quantity must still be a whole-number multiple of the verified lot size.

Entry, stop and any target must still align to the verified tick size.

If storage is malformed, duplicated, unreadable, contract-mismatched or no longer compatible with the draft, the evidence fails closed and is not shown.

## Save and cleanup behavior

The paper draft remains the primary save operation.

If the draft saves but the optional evidence sidecar cannot be written, the draft is kept and the user is told that reference evidence could not be retained.

Saving the same contract without a verified broker reference removes any prior sidecar for that draft.

Removing a draft from Paper Trades also removes its reference-evidence sidecar.

## Storage and backup boundary

The sidecar uses a dedicated sessionStorage namespace:

`nivedge.manual-paper-draft-reference-evidence.v1`

It is intentionally separate from `nivedge.manual-paper-drafts.v1`.

Portable manual-draft backup/export remains unchanged and does not include broker reference evidence.

Restoring a draft backup does not create or restore broker reference evidence.

This prevents a portable hypothetical-input file from being mistaken for preserved broker-market evidence.

## Paper Trades presentation

When compatible evidence is available, Paper Trades shows a dedicated “BROKER REFERENCE / SESSION EVIDENCE” panel with contract, reference LTP, lot size, tick size, observation time and source.

The panel states that the information is not a fill, executable quote, order, position, account history or performance evidence, and that it is excluded from draft backup files.

## Descriptive plan-vs-reference review

Paper Trades derives a small comparison from the already-validated saved draft and its session reference evidence:

- planned entry minus the saved broker reference in rupees;
- the same difference expressed in verified tick-size units;
- planned quantity expressed as verified contract lots;
- a neutral relationship label: above, below or at the saved reference.

The comparison is derived at render time and is not stored as a separate result or performance record.

It does not classify the plan as good, bad, favorable, unfavorable, early, late or optimal. It is explicitly not slippage, execution quality, edge, profitability, a recommendation or a current quote.

If the sidecar no longer matches the draft or the draft no longer satisfies the verified lot/tick constraints, the comparison fails closed and is not shown.

## Refresh navigation

When compatible reference evidence is present in Paper Trades, the draft keeps its normal public `/trader` reopen action and also exposes two explicit development-only actions:

- **Refresh broker reference** opens the exact contract in `/development/trader`.
- **Review development Option Chain** opens the exact contract in `/development/options`.

Only contract identity (underlying, expiry, strike and call/put side) is carried in those links. The saved LTP, source label, observed timestamp, snapshot age and policy reference are never copied into URL state.

The protected development routes re-verify the approved Development account and broker session and re-request the broker snapshot server-side. The historical sidecar value is therefore never presented as a current quote.

The evidence panel also shows the snapshot age at the time the original reference was loaded and the time the evidence was attached to the paper draft.

## Execution boundary

This checkpoint adds no:

- live order submission;
- order modification;
- order cancellation;
- broker position creation;
- simulated fill creation;
- background market polling;
- account-history persistence.

The feature only carries review provenance for a paper-plan input that was already validated through the existing Zerodha development workflow.

## Verification

Automated checks cover:

- exact contract binding;
- lot-size compatibility;
- tick-size compatibility;
- note edits without false invalidation;
- mismatch rejection;
- malformed/duplicate sidecar rejection;
- unreadable storage fail-closed behavior;
- failed-write preservation of the previous valid sidecar;
- explicit cleanup;
- Paper Trades presentation and removal wiring;
- unchanged manual-draft backup schema;
- sessionStorage-only storage;
- continued absence of live-order behavior.
