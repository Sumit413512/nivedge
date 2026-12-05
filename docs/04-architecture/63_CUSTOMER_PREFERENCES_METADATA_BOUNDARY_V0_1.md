# Customer Preferences Metadata Boundary v0.1

Date: 2026-12-02
Status: Reviewed implementation boundary
Scope: Signed-in customer UI and paper-planning preferences
Authorization value: None

## Storage decision

NIVEDGE stores the first customer preference contract under:

`user.user_metadata.nivedge_preferences`

The write path is the signed-in customer's normal Supabase Auth session:

`supabase.auth.updateUser({ data: ... })`

The server action first retrieves and verifies the authenticated customer, preserves unrelated user metadata, and replaces only the versioned `nivedge_preferences` value.

No service-role key, Auth admin API, database migration, public profile table, broker credential or execution endpoint is required for this release.

## Why user metadata is acceptable here

Supabase user metadata is editable by the authenticated user. Therefore NIVEDGE treats it as **untrusted preference input**, never authorization state.

Allowed uses:
- trading-style personalization;
- preferred market segments;
- timezone preference;
- paper-planning default quantity;
- paper-planning risk preference;
- default foreground alert direction;
- notification intent;
- theme intent.

Forbidden uses:
- identity verification;
- MFA or session assurance;
- broker authorization;
- provider entitlement;
- live-order permission;
- execution sizing;
- compliance state;
- role or tenant authorization;
- security decisions.

Any future server-side operation that affects money, broker state or protected data must ignore this metadata for authorization.

## Version 1 contract

`nivedge_preferences.version = 1`

Fields:
- `tradingStyle`: intraday | swing | positional | mixed
- `preferredSegments`: one or more reviewed NIVEDGE market segments
- `timeZone`: bounded reviewed timezone catalogue
- `defaultQuantity`: integer 1–1,000,000
- `riskPerTradeBps`: integer 10–500 (0.10%–5.00%)
- `defaultAlertDirection`: above | below
- `priceAlertNotificationIntent`: boolean
- `productUpdateIntent`: boolean
- `theme`: system | light | dark

Malformed stored fields fall back to safe product defaults. Submitted form values are validated strictly and rejected when an unrecognized enum/segment or out-of-range numeric value is supplied.

## Notification boundary

The two notification fields record user intent only.

They do not:
- start background market monitoring;
- request browser notification permission;
- send email, SMS, push or WhatsApp messages;
- create a scheduled job;
- subscribe the user to marketing automatically.

The existing Watchlist & Alerts workspace remains foreground-evaluated until a separately reviewed notification transport and scheduler are built.

## Theme and timezone boundary

Theme and timezone remain user-controlled display preferences, never security or trading-policy inputs.

The protected Account overview now consumes the saved timezone for one authoritative account timestamp: the Supabase account-creation timestamp. Formatting is deterministic and display-only; the raw ISO timestamp remains the `<time dateTime>` value.

This first active timezone use deliberately does **not**:
- convert market-data/source timestamps away from their authoritative context;
- change freshness/session calculations;
- make public Markets/Trader/Options routes depend on a signed-in session;
- change persistence timestamps;
- affect authorization or execution.

The saved theme is now consumed only by already-authenticated Account, Preferences and Security surfaces. Explicit `dark` applies the reviewed dark account palette, explicit `light` retains the light account palette even when the operating system prefers dark, and `system` follows the operating-system color-scheme preference for those protected surfaces.

This scoped theme activation deliberately does **not** make the public root layout, Markets, Trader, Options or other public product routes read Auth/session state. Header/footer and public product theme behavior remain unchanged. Broader timezone presentation and any future global-theme architecture remain pending route-by-route review.

## Explicit downstream planning defaults

A saved preference does not silently alter public market or trader pages.

The protected Preferences page exposes explicit launch links that carry only
bounded, non-sensitive planning hints:

- `quantity=<1..1000000>` for the paper planner;
- `direction=above|below` for the Watchlist alert builder.

The receiving public route validates the query again before passing it to a
client component.

Precedence:
- an existing saved paper draft overrides the account quantity preference;
- a verified option contract lot size overrides the account quantity preference;
- only when neither exists may the explicit quantity hint prefill the planner.

The risk-per-trade preference is not auto-applied. Safe capital sizing requires
account value and stop-distance context, so NIVEDGE keeps that field
informational until a separately reviewed risk-sizing workflow exists.

These hints never:
- create an alert;
- save a paper draft;
- submit an order;
- authorize a broker;
- change execution permissions.

## Reset behavior

Reset writes `nivedge_preferences: null` while preserving unrelated user metadata.

The reader treats a null/missing preference object as the documented NIVEDGE defaults.

Security enrollment, broker state and all other user metadata remain untouched.

## Verification

Release acceptance requires:
- pure preference parser/codec tests;
- rejection of invalid/tampered form values;
- static proof that preference actions contain no admin/service-role/execution path;
- signed-in browser save → reload → Account Saved state → reset → Defaults lifecycle;
- post-sign-out protection of `/account/preferences`;
- desktop and mobile viewport fit;
- full CI, Cloudflare Preview and customer-auth rehearsal gates.
