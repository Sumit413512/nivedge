# Trader Workspace Information Architecture v0.1

Date: 2026-10-02
Gate: 4 — Development Foundation

## Purpose

NIVEDGE now has a dedicated trader-facing workspace at `/trader`.

The workspace is an evidence-first decision surface. It is not an admin console, broker terminal, recommendation feed or synthetic market-data demo.

Its core interaction sequence is:

`Discover -> Inspect evidence -> Understand setup -> Prepare paper plan -> Monitor/journal -> Separate live flow only when explicitly enabled`

## Trader information boundary

The trader route may show only information a trader can understand or act on.

Trader-relevant states include:

- published opportunity availability;
- market data unavailable/delayed state;
- evidence available/partial/insufficient state;
- expert/source provenance;
- paper/simulation labels;
- user-entered paper risk calculations;
- publish/evidence/validity timestamps;
- watchlist state local to the current browser session.

The trader route must not expose operational internals such as:

- Supabase health;
- database schema/migration state;
- queue internals;
- worker lease/reconciliation details;
- webhook/provider HTTP diagnostics;
- command-receipt/persistence adapter internals.

Those remain architecture/operations concerns.

## Controlled read model

The trader workspace reuses the existing controlled public marketplace read model.

The new projection:

`readTraderWorkspaceOpportunities()`

resolves only opportunities that:

1. are published through the existing opportunity repository; and
2. retain an eligible public expert identity through the existing expert repository.

The projection does not fabricate:

- index values;
- current/reference prices;
- expert performance;
- entry/stop/target levels;
- signal scores;
- P&L;
- broker connection state;
- market session state;
- signal-level evidence.

If a source is unavailable, the UI shows an explicit unavailable/insufficient state.

## Market context

The workspace reserves compact decision-context slots for:

- NIFTY 50;
- BANK NIFTY;
- INDIA VIX;
- market session;
- refresh time;
- trader-relevant mode/status.

Until a real approved market-data source is connected, those values remain `Unavailable`/not connected.

Hardcoded live-looking index values are prohibited.

## Trader Action Bar

The sticky Trader Action Bar provides:

- search by symbol/source;
- opportunity view;
- session watchlist view;
- evidence inspection;
- paper-trade planning;
- paper positions state;
- journal/evidence timeline.

The action bar is navigation/control only. It does not invoke broker submission or persistence APIs.

## Opportunity stream

The opportunity stream is derived only from eligible published records.

Each row may show:

- symbol;
- market;
- immutable version;
- direction;
- evidence coverage;
- publication timestamp;
- expert-originated provenance.

Reference/current price remains unavailable until an approved market-data source exists.

The stream intentionally does not synthesize risk/reward, targets, entry or stop values.

## Expert provenance

Expert-originated setups remain labelled as such.

The controlled trader projection retains public provenance already available from the approved expert record:

- expert display identity;
- organization and source label;
- registered/legal name;
- registration type, identifier and current status;
- registration validity timestamps when supplied;
- last-verification timestamp when supplied;
- current publication-permission state;
- publication/version identity.

When a setup is selected, the decision pane exposes this context in a dedicated Expert Provenance section and links to the expert Evidence Passport. Missing timestamps remain unavailable rather than being inferred.

Regulatory identity and publication permission are identity/provenance facts only. The UI must not convert them into a generic “verified expert” or “trusted expert” badge, a performance score, a trade-quality claim, a guarantee or a NIVEDGE endorsement.

An expert idea is not silently relabelled as a NIVEDGE recommendation.

## Evidence panel

The evidence panel distinguishes:

- passport-level evidence that actually exists; and
- signal-level evidence that the current public projection does not expose.

The UI includes trader-readable categories for:

- Price Action;
- Volume / Participation;
- Trend / Structure;
- Momentum;
- Volatility;
- Relative Strength;
- Market / Sector Context;
- Fundamental / Event Context.

Until signal-level evidence exists, every category is explicitly marked `Insufficient`.

The route does not generate a technical thesis from missing evidence.

The “Why this setup?”, “What would invalidate this?” and “Evidence changed since discovery” sections therefore fail closed when the required facts are unavailable.

## Paper planning

Paper planning is deliberately prominent.

The exact visible boundary is:

`PAPER / SIMULATED — NO BROKER EXECUTION`

The current form accepts user-entered:

- quantity;
- intended entry;
- stop/invalidation;
- optional target;
- thesis/journal note.

The UI calculates only from those user-entered values:

- simulated notional;
- approximate risk;
- approximate reward;
- risk/reward.

No market price, slippage, charges, fill or broker state is inferred.

Submitting the form prepares only a page-session draft.

The trader workspace now retains one structured session draft per immutable opportunity version while the page remains mounted. A saved draft records only:

- the selected opportunity version and expert/source label;
- the user's quantity, intended entry, stop/invalidation and optional target;
- the user's optional paper thesis/journal note;
- deterministic notional, approximate risk/reward calculations derived only from those entered values;
- the local draft-preparation timestamp.

Draft preparation fails closed for non-whole-number quantity, zero-risk entry/stop pairs, neutral setups and directionally inconsistent stop/target values. Switching opportunities clears unrelated form values unless that exact opportunity version already has a saved session draft.

The draft review surface is explicitly labelled:

`PLAN ONLY — NO SIMULATED FILL / NO BROKER EXECUTION`

It does not:

- persist a paper position;
- survive a page reload as durable account data;
- call a broker;
- reserve funds;
- create an execution intent;
- produce a paper fill;
- create broker evidence.

## Paper positions

The action bar includes a paper-positions destination, but the current state deliberately reports no persisted paper positions.

Session paper drafts are reviewable above the paper-position state, but they remain plans only and are never promoted to positions by the presentation layer.

A real paper position may exist only after a future paper engine creates simulation evidence with:

- market-data provenance;
- methodology version;
- simulated fill timestamp;
- simulated fill price;
- quantity.

This preserves the existing Paper Follow evidence contract.

## Watchlist

The current watchlist is explicitly session-only.

It is a presentation convenience, not durable user data.

No database write or account synchronization occurs.

## Evidence timeline

The timeline is built from timestamps already present in the controlled projection plus an explicit local UI event when the user saves a session paper draft:

- published timestamp;
- evidence passport calculated timestamp;
- session paper-draft preparation timestamp;
- validity boundary.

The paper-draft event is labelled as a page-session planning event and explicitly states that no market price, simulated fill, broker order or position was created.

It does not infer detection time, execution time or exit time.

Missing source timestamps stay missing.

## Reliability states

The trader route has deliberate states for:

- loading;
- empty opportunity feed;
- filtered-empty feed;
- unavailable market context;
- insufficient evidence;
- no selected opportunity;
- no persisted paper positions;
- route-level load failure.

The error boundary does not expose raw “Request failed” text.

It explains:

- what could not be loaded;
- that no order was created/sent;
- that broker/paper state was not changed;
- that the user can safely retry the read view.

## Accessibility and responsiveness

The implementation uses:

- semantic native buttons/forms/links;
- keyboard-operable controls;
- visible focus behavior inherited from the application baseline;
- `aria-live`/status messaging for empty/form states;
- responsive desktop/tablet/mobile layouts;
- reduced-motion handling;
- dark/light system-theme compatibility;
- Indian INR formatting and IST timestamp formatting.

## Safety boundaries

This checkpoint does not enable:

- live broker execution;
- provider HTTP;
- broker credentials;
- database persistence;
- durable watchlists;
- durable paper positions;
- market-data ingestion;
- expert-performance claims;
- automatic recommendation/ranking;
- PlaceAI changes.

The workspace is a professional decision shell over existing approved read contracts, not a hidden production behavior change.
