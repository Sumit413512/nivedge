# Development ingestion, automatic exits and portfolio

Date: 2026-10-21. Development only, project `pnnnujpxugsuiqmcatcz`.

## Trusted ingestion

`private.ingest_development_paper_quote(jsonb)` requires an enabled, unexpired approval for the exact owner and instrument. Provider/rights references and simulation friction come from that approval. The approval table starts empty. No vendor, credential, HTTP ingestion endpoint or worker is activated. Issue #7 still requires a licensed/authorized provider and documented display/use rights before connecting an adapter.

The function checks current development access, exact fields, positive finite prices, bid/ask ordering, timezone-aware timestamps and 30-second freshness. It serializes observation identity and fingerprints the body: exact replay returns `already_ingested`; changed replay fails. Observations are immutable. Anonymous, authenticated and service roles cannot execute ingestion or access approvals/quotes directly. A future producer requires a separately reviewed narrow server binding; never grant browser or general service-role access.

Fixture approvals are confined to the marked disposable accounts. Their evidence remains `fixture`; their rights references explicitly are not licenses. Test success establishes no real provider entitlement.

## Automatic exits

An insert trigger evaluates exit observations independently of the browser. The actor-parameter mutation core has all client execute rights revoked. The user RPC derives its actor from fresh authorization and rejects `auto_close`. The trigger checks current account/access and, for licensed observations, the exact active entitlement. It does not impersonate JWTs.

Only the newly inserted latest observation may trigger. Older arrivals cannot override newer data. The quote must follow opening and satisfy approval/freshness/no-future rules. Last price determines stop/target crossing; the opposite-side quote determines the actual simulated fill with adverse slippage. Long exits require bid; short exits require ask. Gaps fill at that observed price, never an invented threshold. Missing prices, unusable data and unchanged thresholds leave the position open.

Automatic/manual exits share locks, revision checks, full-quantity fills, gross P&L, charges, evidence, receipts and audit in one transaction. Audit failure rolls back ingestion and every exit write. Replay creates no additional fill or charge. Revoked access permits no automatic operation. No broker order is submitted.

## Complete portfolio

The development-only API/page at `/api/development/paper/portfolio` and `/development/paper/portfolio` require approved sign-in and current database capability. One MVCC statement binds owner states to request-specific approved marks. All six stored plan states are included, with limits of 200 plans and 2 MiB. Exceeding either bound returns an error, never a partial total. Journals are excluded.

The storage codec and existing portfolio/accounting functions validate/project the overview. Marks cannot move between requests sharing an instrument. Missing/stale/future marks keep current aggregate P&L unknown; no open positions means zero unrealized P&L. Closed net P&L includes recorded simulated charges, without estimating future fees. This is not a cash/settlement wallet.

The UI is a timestamped snapshot with explicit refresh and matching saved-detail links, not a streaming-price claim. The shared list consistently uses the app's light palette even under an operating-system dark preference.

## Change control

Forward migrations: `20261021093443_development_paper_portfolio.sql` and `20261021115617_development_paper_automatic_exits.sql`. Previous SQL/M001 types remain immutable. Public types add only the no-argument portfolio RPC. Exact hashes and negative drift tests remain enforced. Production approval remains false.
