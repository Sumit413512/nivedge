# NIVEDGE Product Rebuild Roadmap v1.0

Date: 2026-10-02
Status: Active staged rebuild
Primary market: India
Primary user: Indian options trader
Secondary users: Crypto traders, forex traders, Indian/foreign equity swing traders

## Product direction

NIVEDGE should feel like a serious trading workspace, not an AI demo, a tip feed, a social platform, or a generic analytics dashboard.

The product should use plain trading language. Words such as "AI", "intelligence", "evidence", "proof", "decision" and "confidence" are not product decoration and should appear only where they describe a real capability or state.

The interaction model should feel familiar to users of modern Indian broker terminals:
- quick symbol search;
- watchlists;
- option chain;
- charts;
- positions and orders;
- alerts;
- strategy/basket workflows;
- journal/history;
- broker connections;
- clean mobile adaptation.

NIVEDGE differentiates itself through transparent setup context, structured paper practice, source/provenance visibility, risk controls and later broker-connected execution—not through unfamiliar vocabulary.

## Audience priority

### 1. Indian options traders
First-class workflows:
- NIFTY, BANK NIFTY, FINNIFTY and eligible stock options;
- expiry switching;
- ATM centering;
- strike ladder;
- CE/PE side-by-side chain;
- LTP, bid/ask, volume, OI, change in OI, IV and Greeks when approved feeds are available;
- PCR, Max Pain, ATM IV and India VIX when sourced;
- strategy/basket planning;
- open-position markers;
- risk preview;
- paper trading;
- broker connection and explicit live flow.

### 2. Crypto traders
Later first-class workflows:
- spot/perpetual distinction;
- 24x7 session handling;
- funding rate and open interest where sourced;
- leverage and liquidation-aware risk views;
- exchange connection isolation;
- crypto-specific paper/live labeling.

### 3. Forex traders
Later first-class workflows:
- pairs;
- pip/tick conventions;
- session context;
- spread-aware risk;
- leverage/margin context;
- provider/broker regional availability.

### 4. Equity swing traders
Workflows:
- Indian and later international equities;
- watchlists;
- daily/weekly chart context;
- alerts;
- setup tracking;
- event calendar context where sourced;
- paper plan;
- trade journal.

## Design language

### Familiarity
Use market-standard labels where users already know them:
Watchlist, Option Chain, Chart, Orders, Positions, Funds, Alerts, Basket, Strategy, Journal, Brokers.

Avoid renaming familiar concepts only to sound proprietary.

### Visual tone
- professional, calm and dense enough for active traders;
- compact header and persistent working navigation;
- dark/light compatible;
- restrained green/red only for market semantics;
- high-quality numeric alignment;
- no neon casino styling;
- no giant empty cards;
- no excessive gradients, glow or animated decoration;
- no fake live data.

### Accessibility
- keyboard reachable actions;
- visible focus;
- semantic labels;
- minimum useful mobile tap size;
- readable contrast;
- reduced-motion support;
- no color-only meaning.

## Staged delivery model

Every implementation stage follows the same engineering cycle:

1. PLAN
   - define user workflow;
   - inspect existing contracts;
   - define explicit non-goals and safety boundaries;
   - identify backend/data dependencies.

2. BUILD
   - create or reuse domain/read models;
   - implement frontend components;
   - implement backend/service boundary only when required;
   - keep provider payloads outside presentation components.

3. VERIFY
   - typecheck;
   - repository verification suite;
   - targeted behavior tests;
   - production build;
   - deployment checks.

4. VISUAL QA
   - desktop browser snapshot;
   - tablet/mobile snapshot;
   - interaction check;
   - empty/loading/error/partial-data check;
   - console/error-overlay check.

5. PREVIEW
   - GitHub PR;
   - Cloudflare PR preview;
   - Vercel preview when connected;
   - browser QA against deployed preview.

6. RELEASE
   - merge only after checks pass;
   - verify main deployment and /healthz;
   - record checkpoint;
   - preserve rollback path.

## Stage 1 — Product shell, language and navigation

Goal: make the product immediately understandable to traders.

Deliver:
- trader-friendly homepage;
- audience positioning: Options first, then Stocks, Crypto, Forex;
- simplified navigation;
- consistent product terminology;
- compact market-style visual system;
- remove overuse of abstract AI-style terms;
- retain explicit safety labels only where materially required;
- responsive shell.

Backend change: none.
Broker activation: none.

Exit criteria:
- build and tests pass;
- homepage/trader load on preview;
- no broken nav;
- mobile has no horizontal page overflow.

## Stage 2 — Core trader workspace

Goal: make /trader the daily working surface.

Deliver:
- top market strip;
- symbol/contract search;
- segment switcher;
- watchlist;
- setup/opportunity list;
- selected instrument panel;
- chart region contract;
- quick actions;
- paper plan;
- journal/timeline;
- structured unavailable/stale/error states.

Language:
- use "Setup", "Why it is showing", "Risks", "Paper trade", "Source";
- reserve "evidence" for actual source/evidence details, not every heading.

Backend:
- controlled trader read model;
- no direct provider payload rendering.

## Stage 3 — Indian Options workspace

Goal: first-class Indian derivatives workflow.

Deliver:
- option-chain route/component;
- underlying and expiry selector;
- ATM centering;
- strike ladder;
- calls/puts columns;
- chain settings;
- Greeks toggle;
- OI/volume/IV columns;
- position marker contract;
- basket/strategy draft;
- option-specific paper planner;
- market metric footer.

Data rule:
- if approved market feed is absent, show unavailable state;
- do not generate sample live prices on production paths.

Production activation rule:
- public Option Chain provider selection must retain reviewed platform-redistribution rights;
- production reads additionally require an exact launch-readiness evidence record covering transport review, credential binding, rate/reconnect/cache/outage policy, instrument/freshness acceptance, browser acceptance, operations ownership and rollback;
- missing/mismatched production evidence fails before provider I/O.

Backend:
- provider-neutral option-chain domain;
- normalized quote/derivatives contracts;
- caching/freshness model;
- market-session timestamps in IST.

## Stage 4 — Paper trading engine

Goal: turn paper planning into auditable simulation.

Deliver:
- durable paper accounts;
- simulated orders;
- pending/open/closed paper positions;
- fill methodology and version;
- charges/slippage policy;
- realized/unrealized simulated P&L;
- exit reasons;
- original setup snapshot;
- journal linkage.

Backend:
- dedicated paper execution service;
- persistence schema with RLS;
- market-data provenance requirement;
- deterministic simulation rules.

Safety:
- every screen says PAPER where confusion is possible;
- never reuse broker/live order records as simulated orders.

## Stage 5 — Broker connections

Goal: let users connect supported Indian brokers safely.

Priority:
1. Zerodha
2. Upstox
3. Dhan
4. additional brokers only after capability review.

Deliver:
- Brokers page;
- provider cards;
- connection status;
- permissions/capabilities;
- last successful sync;
- reconnect/disconnect;
- account selector when provider supports it;
- connection-specific error recovery;
- clear "paper only" fallback when live capability is unavailable.

Backend:
- OAuth/token exchange handled server-side;
- encrypted secret storage;
- capability-scoped connection records;
- sync health;
- token refresh/re-auth contracts;
- no secrets in browser or logs.

Live execution remains separate from connection.

## Stage 6 — Live execution review flow

Goal: explicit user-controlled execution only after all safety gates pass.

Deliver:
- order ticket;
- quantity/lot validation;
- price/order type;
- margin preview where available;
- risk acknowledgement;
- final review screen;
- fresh AAL2/TOTP requirement where policy requires;
- provider acknowledgement state;
- reconciliation state;
- fills shown only from authoritative broker evidence.

Non-goals:
- no silent auto-follow;
- no blind retry after ambiguous submission;
- no presentation-layer broker calls.

## Stage 7 — Strategy and basket workspace

Goal: support multi-leg option workflows.

Deliver:
- leg builder;
- common strategy templates as convenience only;
- net premium/debit/credit;
- max-risk/max-reward only when derivable from complete inputs;
- payoff visualization;
- Greeks aggregation where sourced;
- basket paper execution;
- later broker basket mapping per provider capability.

## Stage 8 — Alerts and watchlists

Goal: reduce manual monitoring.

Deliver:
- durable watchlists;
- price alerts;
- setup-state alerts;
- expiry reminders;
- paper stop/target alerts;
- broker connection attention alerts;
- notification preferences.

Backend:
- durable alert definitions;
- scheduler/event ingestion;
- deduplication;
- delivery audit;
- rate limits.

### Durable price alert storage and account-sync candidate

The reviewed [database draft](../../supabase/drafts/029_durable_watchlists_and_price_alerts.sql)
models account-owned watch items and price alert definitions independently. Removing an
instrument from a watchlist leaves its alerts intact. Deleting the Auth user removes both sets
of records. The instrument keys match the existing browser catalogue.

Each account can use 100 alert slots. The unique account/slot constraint enforces that cap
on concurrent saves. A future client supplies a stable UUID per new definition and retries
with the same UUID. A retry must preserve changes such as pausing an alert. A slot collision
requires choosing another free slot, while a duplicate UUID returns the saved definition.
Targets use exact decimal storage with up to 18 decimal places and the existing maximum
of one trillion. Future import must report unsupported precision or capacity to the user.

The [disposable SQL rehearsal](../../supabase/tests/durable_market_monitoring_rehearsal.sql)
checks owner isolation, grants, retry behavior, input limits, and account deletion. The exact
reviewed transaction now also has a controlled development migration source. Verified-customer
server actions load and mutate only the caller's RLS-filtered records, while browser storage
remains the fail-safe. The isolated customer lifecycle merges browser records, reloads the
account state and retrieves it from a second browser. Hosted activation still requires exact
migration application and post-promotion inspection in the dedicated NIVEDGE environment.
Background evaluation and delivery require separately reviewed ingestion, deduplication
and notification transport.

Foreground browser notification delivery is a separate bounded capability. It requests
permission only from an explicit user action, evaluates only snapshots loaded into the open
workspace, emits once per transition into a met condition, and re-arms only after the alert
returns to waiting or is disabled. It does not use a service worker, timer, provider poller or
server scheduler and must not be presented as background monitoring.

For verified signed-in customers, the existing `priceAlertNotificationIntent` account
preference now gates this foreground delivery path. The preference is user-editable metadata,
not authorization: intent off pauses foreground notification emission even if the browser has
permission, while intent on still cannot request or grant device permission automatically.
Signed-out/browser-only monitoring retains explicit device-only opt-in. This preference does
not activate email, SMS, push vendors, service workers, server schedulers or background
evaluation.

The first [background alert evaluation contract](./BACKGROUND_ALERT_EVALUATION_V0_1.md)
is now source-verifiable but side-effect free. It binds exact account scope, immutable alert
definition identity, bounded/fresh market observations, trigger episodes, account notification
intent and per-cycle capacity into deterministic delivery intents plus metadata-only audit
decisions. Sustained trigger episodes deduplicate, temporary data outages preserve episode
state, waiting/disabled/removed alerts re-arm, and intent/rate deferral can resume without
manufacturing another episode. This contract performs no polling, timer, database write,
queue publication, notification transport, broker call or order execution; those remain
separate reviewed stages.

The follow-on [background alert persistence command contract](./BACKGROUND_ALERT_PERSISTENCE_COMMAND_V0_1.md)
turns one completed evaluation cycle into a deterministic, all-or-nothing, receipt-idempotent
persistence command. It binds the exact previous-state snapshot, replacement trigger-episode
state, new delivery intents and metadata-only audit envelopes with explicit uniqueness and
compare-and-set preconditions. It is still side-effect free: no database client, SQL execution,
scheduler, queue or notification transport is activated while the hosted development database
connector remains uninspectable.

The [background alert transport lifecycle contract](./BACKGROUND_ALERT_TRANSPORT_LIFECYCLE_V0_1.md)
defines the next provider-neutral boundary after a delivery intent has been durably planned.
It requires an account/intent-bound channel permit, persists deterministic attempt identity before
any future send, binds retries to an exact retry-policy snapshot, separates provider acknowledgement
from end-user receipt, applies bounded exponential retry only to explicit retryable failures, and
moves transport-ambiguous outcomes to manual review rather than risking duplicate delivery. The
contract remains side-effect free and activates no email, SMS, web push, provider, queue or scheduler.

The [transport persistence command contract](./BACKGROUND_ALERT_TRANSPORT_PERSISTENCE_COMMAND_V0_1.md)
adds the atomic compare-and-set boundary for those lifecycle transitions. Attempt planning requires
the delivery intent to exist, the exact previous-state snapshot to match, and a unique attempt/audit
identity before replacement state plus attempt evidence can be persisted. Observation transitions
require the attempt to exist and persist unique outcome/audit evidence with exact normalized
acknowledgement, retry, terminal or ambiguous semantics. The command is receipt-idempotent and
side-effect free; no database adapter or notification transport is activated.

The first authoritative non-price alert family is documented in
[Paper Position Boundary Alert v0.1](./PAPER_POSITION_BOUNDARY_ALERT_V0_1.md).
It derives stop-loss/target triggers only through the verified paper-trading domain,
reuses the account-scoped background alert episode/audit state and the generic transport
intent, preserves first-trigger evidence across notification-intent deferral, deduplicates
sustained boundary conditions and re-arms only after the mark returns inside the plan.
It does not auto-close a paper position or activate any scheduler, provider or notification
transport. Durable persistence for this generic family remains a separately reviewed boundary.

The [non-price alert evaluation persistence contract](./BACKGROUND_ALERT_NON_PRICE_PERSISTENCE_COMMAND_V0_1.md)
now adds receipt-idempotent, full-state compare-and-set persistence commands for explicitly reviewed
non-price families without weakening the price-specific PR #372 boundary. The first supported family
is paper-position stop/target: reviewed namespaces, trigger evidence, generic transport intents and
audit event/reason combinations are revalidated, unrelated price/other-family episodes must remain
unchanged, and each new delivery intent must bind one planned-delivery audit in the same atomic
command. It remains source-only and side-effect free; no hosted database adapter, scheduler or
notification provider is activated while the NIVEDGE Development database connector is uninspectable.


The setup-validity portion of Stage 8 is documented in
[Paper Setup Expiry Alert v0.1](./PAPER_SETUP_EXPIRY_ALERT_V0_1.md).
It reuses validated `PaperSetupSnapshot` identity/chronology to produce a bounded
pre-expiry reminder and a separate expired-state alert. Shared condition-to-episode
logic is extracted so paper stop/target and setup expiry use the same account scope,
definition binding, notification-intent deferral, deduplication, re-arm, audit and
generic transport-intent mechanics. Missing `validUntil` stays inactive rather than
fabricated. Current withdrawn/suspended opportunity-state alerts remain pending until
a separately validated current opportunity-state source is available. The generic
evaluation persistence contract now includes this family through an explicit setup validator,
so reminder and reminder→expired transitions have source-level atomic CAS/receipt semantics.
Hosted activation remains separate and blocked while the development database is uninspectable.


The remaining broker-connection attention family is documented in
[Broker Connection Attention Alert v0.1](./BROKER_CONNECTION_ATTENTION_ALERT_V0_1.md).
It consumes only a validated timestamped current `BrokerConnectionSummary` snapshot,
selects one prioritized attention condition (unexpected revoked/disconnected only with
explicit matching disruption evidence, reauthorization, degraded, missing sync or stale
sync), preserves active episodes through stale/future connection evidence, and reuses the
shared episode/audit/transport stack. Intentional disconnect/revocation remains non-alerting. Public provider
readiness is explicitly not accepted as customer connection evidence. No broker poll,
credential mutation, scheduler or notification transport is activated by this source contract.
The explicit `broker_connection_attention` validator in the non-price persistence command
now adds shared full-state CAS, family namespace/audit validation and atomic intent/audit
binding for this family. This remains source-only; no hosted database adapter is activated.


## Stage 9 — Crypto workspace

Goal: adapt the core shell without forcing Indian-market assumptions onto crypto.

Deliver:
- spot/perpetual selector;
- 24x7 market status;
- funding/OI where sourced;
- leverage and liquidation context;
- crypto watchlists;
- exchange connections;
- paper/live isolation.

## Stage 10 — Forex workspace

Goal: pair-centric workflow.

Deliver:
- currency-pair search;
- session panel;
- pip/tick formatting;
- spread-aware planning;
- economic-event context when sourced;
- broker/provider availability controls.

## Stage 11 — Equity swing workspace

Goal: slower-timeframe investing/trading workflow.

Deliver:
- Indian and supported foreign equities;
- daily/weekly workspace;
- alerts;
- corporate/event context where licensed;
- position journal;
- setup aging;
- longer-horizon risk tracking.

## Stage 12 — Accounts, preferences and onboarding

Deliver:
- user onboarding by trading style;
- preferred segments;
- default lot/quantity preferences without auto-ordering;
- theme;
- timezone/display preferences;
- risk defaults;
- notification settings;
- account security;
- connected brokers/exchanges.

## Stage 13 — Backend hardening and data platform

Deliver:
- dedicated NIVEDGE Supabase environment;
- applied migration set only after rehearsal;
- strict RLS;
- server-only secrets;
- audit events;
- market-data ingestion boundaries;
- caches;
- rate limiting;
- observability;
- disaster recovery;
- provider degradation behavior.

## Stage 14 — Performance and mobile trading quality

Deliver:
- keyboard shortcuts for desktop;
- large-list virtualization where needed;
- fast symbol search;
- cached read models;
- mobile bottom-action treatment where useful;
- low-bandwidth states;
- Web Vitals budget;
- reduced JavaScript where possible.

The first desktop-shortcut slice uses one bounded navigation-only contract in the Trader workspace.
It assigns non-conflicting `Alt+Shift` shortcuts to search, Trade Ideas, Setup details, Paper Trade,
Paper positions and Journal. Editable controls, key repeats, IME composition, Ctrl/Meta chords and
already-prevented events suppress shortcut handling. The global `/` command palette remains
unchanged. Shortcut actions only focus/scroll existing controls and sections; they cannot save a
paper draft, create a position, call a broker or submit an order. The shortcut guide is hidden from
the mobile action layout, and the product browser rehearsal verifies real desktop keyboard focus.


### Bounded Option Chain rendering

The Indian Options workspace now treats large licensed-provider chains as a measured Stage 14
runtime boundary. The canonical domain rejects more than 1,024 strikes in one snapshot before
projection, preventing an unbounded provider payload from becoming an application memory/rendering
problem. The browser initially renders at most 81 validated strikes centered on an explicitly
selected strike when present, otherwise on ATM. Full-chain metrics still use the complete validated
snapshot, so presentation windowing never changes PCR/Max Pain/ATM calculations or provider
completeness evidence. Users can explicitly expand to every validated strike, and the presentation
window automatically resets when the underlying/expiry context changes.

### Paper portfolio quote concurrency

The durable Paper Trades portfolio read model now validates the complete aggregate snapshot
before provider I/O and then caps independent open-position market quote reads at four
concurrent requests. This replaces serial N-position latency without introducing unbounded
`Promise.all`, hidden retry or provider fallback. Read results are reduced deterministically
and retain existing freshness, accounting, stop/target and newest-first ordering semantics.
See [Paper Portfolio Quote Concurrency v0.1](./PAPER_PORTFOLIO_QUOTE_CONCURRENCY_V0_1.md).

### Local browser Web Vitals regression

The Stage 14 local-production mobile Chromium smoke now records buffered Largest Contentful Paint
and Cumulative Layout Shift from before navigation. Every measured route must keep LCP at or below
2.5 seconds and CLS at or below 0.1 while retaining the existing cold-transfer, FCP, command-readiness
and mobile Trader checks. Layout shifts with recent user input are excluded and CLS 0 is accepted.
This is deterministic CI regression evidence only: it does not claim field p75 Core Web Vitals or
production INP. See [Local Browser Web Vitals Regression v0.1](./65_LOCAL_BROWSER_WEB_VITALS_REGRESSION_V0_1.md).

### Fast reviewed symbol search

The global Find dialog now searches reviewed instrument identities as well as product destinations.
The bounded client-side catalog covers NIFTY/BANKNIFTY/FINNIFTY, the supported Kraken spot symbols
and the existing FX pair catalog. Exact symbols rank first, result count is capped, and navigation
only opens existing market routes. Arbitrary NSE/BSE cash symbols are intentionally excluded until
NIVEDGE owns an authoritative cash-equity directory. The search performs no provider, broker or
database I/O. See [Global Market Symbol Search v0.1](./66_GLOBAL_MARKET_SYMBOL_SEARCH_V0_1.md).


### Lazy global Find payload

The header keeps the Find trigger and `/` keyboard shortcut in a small always-loaded client
launcher, while the dialog, destination catalog and reviewed symbol-search catalog move behind a
React lazy/dynamic import. Opening Find loads that payload on demand; Escape/focus restoration and
the existing bounded reviewed-symbol search semantics are preserved. The local mobile production
browser smoke continues to measure cold initial script transfer before opening Find and separately
budgets command readiness after the user opens it, so initial-JavaScript reduction cannot be bought
by making Find unusably slow. See
[Global Find Lazy Payload v0.1](./69_GLOBAL_FIND_LAZY_PAYLOAD_V0_1.md).

### Data Saver-aware live crypto stream

The public crypto spot WebSocket now waits until the browser network preference is known. When
Data Saver is active, NIVEDGE preserves the REST snapshot and pauses the continuous WebSocket until
the user explicitly starts the stream for the exact selected symbol. Switching symbols does not
carry that override forward, and the choice is not persisted. Isolated rehearsal remains an absolute
streaming block. See [Live Crypto Stream Low-Bandwidth Policy v0.1](./67_LIVE_CRYPTO_STREAM_LOW_BANDWIDTH_V0_1.md).


### Request-cached public marketplace read models

Experts, Trade Ideas and Research now consume a server-only React request cache around the public
marketplace read model. The cache deduplicates repeated reads during one server-render request,
including the same expert/opportunity lookup used by metadata and page rendering. It does not use
persistent Next.js caching, does not retain records across visitors, and does not cache Auth,
account/broker state or live market prices. The underlying public repositories remain empty by
default and fail closed until approved persistence adapters exist. See
[Public Marketplace Request Cache v0.1](./68_PUBLIC_MARKETPLACE_REQUEST_CACHE_V0_1.md).


### Conditional Trader planner payloads

Measured mobile production-browser evidence identified `/trader` as the heaviest cold route at about
176.9 KB of same-origin JavaScript. The option manual planner and broker-linked manual cash planner are
now loaded as separate dynamic chunks because the default `/trader` route renders neither planner.
Their existing components, validation, session-only draft semantics and PAPER-only boundaries are
unchanged when the exact symbol/broker context requires them. On the exact reviewed PR head, cold
`/trader` script transfer fell to **172,449 bytes** while LCP remained about 168 ms, Find open-to-ready
about 837 ms and disabled-Auth session probes stayed at zero. The global cold-script regression ceiling
is tightened from 190 KB to **185 KB** so the measured saving cannot silently regress.

## Stage 15 — Release readiness

Check:
- auth and authorization;
- RLS/security advisors;
- broker credential handling;
- live-order confirmation;
- reconciliation;
- paper/live labeling;
- data freshness;
- legal/compliance copy supplied by qualified counsel where required;
- accessibility;
- responsive QA;
- load/performance;
- observability;
- incident rollback;
- privacy/data retention;
- user support flows.

## Permanent engineering boundaries

- NIVEDGE and PlaceAI remain isolated.
- No production route may fabricate live-looking prices, positions, fills, expert records or regulatory states.
- Presentation components must not call broker/provider APIs directly.
- Paper and live trading records remain distinct.
- Broker connection does not imply order permission.
- Order acknowledgement does not imply fill.
- Ambiguous live submission requires reconciliation before any retry.
- Destructive database migration is not part of UI delivery.
- New provider integrations require explicit capability review and current documentation verification.
