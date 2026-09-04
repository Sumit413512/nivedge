# Paper Follow + Execution Reality Delta Foundation v0.1

Date: 2026-09-04
Gate: 4 — Development Foundation

## Paper follow
A paper-follow action is bound to one immutable published opportunity version. It is not discretionary broker execution and does not automatically create a live order.

A simulated paper fill is valid only when Nivedge has:
- an explicit paper execution mode;
- a market-data source/provenance reference;
- a versioned simulation methodology;
- reference and simulated-fill timestamps;
- supplied simulated price and quantity.

The application must not invent a fill merely because a user selected “paper follow”. If the required market-data input is absent, the state remains `awaiting_market_data` or otherwise unavailable.

## Execution Reality Delta
Version `erd-0.1.0` computes only evidence-derived execution dimensions:
- reference → submission latency;
- submission → broker acknowledgment latency when available;
- acknowledgment → first-fill latency when available;
- fill ratio;
- intended-versus-filled quantity delta;
- absolute price slippage;
- side-aware adverse slippage in basis points (negative means price improvement);
- realized-versus-modeled cost delta when both values exist.

Missing timestamps/prices/costs remain null rather than being inferred. Invalid chronology, impossible quantities and incomplete cost pairs fail closed.

## Separation rule
Execution Reality Delta for broker execution must use broker/reconciled evidence. Paper/simulation outputs may use the same mathematical dimensions for analysis only if they remain explicitly labelled by execution mode; they cannot upgrade themselves into broker or regulatory verification layers.
