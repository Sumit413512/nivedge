# Broker derivative paper risk v0.1

Reviewed: 2026-12-01. Scope: private NIVEDGE broker workflow for Zerodha-linked NFO/BFO contracts.

## Goal

Use the provider-verified contract metadata introduced in Zerodha contract metadata v0.1 to calculate paper-only derivative risk without applying cash-share assumptions or inventing broker margin.

This release does not enable live order submission and does not persist a broker position.

## Supported contracts

The manual derivative planner accepts only validated Zerodha contract metadata for:

- NFO CE;
- NFO PE;
- NFO FUT;
- BFO CE;
- BFO PE;
- BFO FUT when the provider master exposes that instrument type.

The contract snapshot must contain the exact exchange:symbol identity, instrument token, exchange token, expiry, tick size, lot size, instrument type and segment. Options also require a positive strike.

## Quantity model

The user enters a whole-number lot count.

Paper quantity is derived as:

`total units = lots × provider lot size`

The result must remain a positive safe integer. The user cannot override the provider lot size inside the planner.

## Price validation

Entry, stop and target are hypothetical user inputs. They must align to the verified provider tick size.

The current Zerodha last price may be prefilled only as a reference starting input when it is tick-aligned. It remains a quote reference, never a fill.

Direction rules remain the standard paper rules:

- long: stop below entry; target, if present, above entry;
- short: stop above entry; target, if present, below entry.

## Paper risk arithmetic

The planner reuses the core paper-plan arithmetic using the derived contract-unit quantity.

Entered estimated fees and slippage-per-unit are added to planned stop risk and deducted from target reward.

Displayed values include:

- total contract units;
- gross premium reference for options, or gross price-value reference for futures;
- entered estimated costs;
- planned stop risk;
- target reward;
- cost-adjusted break-even;
- target reward:risk.

The gross price-value reference is not broker margin, SPAN exposure, buying power, option maximum loss, delta exposure or executable notional.

## Expiry behavior

A contract that has expired by India trading date can still be inspected as a historical draft snapshot, but a new draft cannot be saved from it.

This prevents an old contract from becoming a new paper hypothesis while still allowing review of prior work.

## Session draft identity

Derivative drafts are stored separately from cash broker drafts under a dedicated session-storage key.

The identity key includes:

- exchange;
- trading symbol;
- provider instrument token.

The stored snapshot additionally retains the provider exchange token and metadata retrieval timestamp.

This avoids treating a future contract with a reused or changed provider identity as the same paper draft.

## Backup and restore

Derivative backups are separate from:

- NSE/BSE cash broker-draft backups;
- option-workspace draft backups;
- durable Paper Trades account history.

A restored backup preserves the historical provider metadata snapshot but does not claim it is still current. The user is directed to reopen the broker contract and re-verify the current Kite instrument master before planning again.

## Workflow routing

For NSE/BSE broker context, Chart & Plan continues to use the cash Trader workflow.

For NFO/BFO broker context, Contract & Plan routes back to the private broker workbench so the exact current provider contract can be verified before editing a derivative plan.

Paper Trades shows a dedicated derivative draft desk for NFO/BFO context and does not show the cash draft desk for those routes.

## Execution boundary

This workflow never:

- submits, modifies or cancels a broker order;
- reserves broker margin;
- assumes a fill;
- creates a durable broker/account position;
- infers contract metadata from the trading symbol;
- converts a session draft into verified account performance.

Live broker execution remains disabled.
