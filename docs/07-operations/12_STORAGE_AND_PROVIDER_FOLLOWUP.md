# Storage and provider follow-up - 27 November 2026

## Current observations

- Dedicated NIVEDGE Development Supabase project `pnnnujpxugsuiqmcatcz` is ACTIVE_HEALTHY in Mumbai. Private development paper records, receipts, fills, quotes and ledger tables are present. No evidence of a capacity failure was found in this inspection; health and table presence are not an end-to-end persistence acceptance test.
- Manual terminal plans currently use session storage. Download/restore provides a user-controlled portable backup of hypothetical inputs and notes, not cloud account sync, a fill, or performance evidence. Closing the tab without downloading still risks losing these drafts.
- Keep the existing Cloudflare website deployment. Do not use the separate PlaceAI database for Nivedge. Adding Render would not itself wire application persistence.
- Account-bound manual-plan persistence remains to be implemented and verified against server-authenticated ownership, replay-safe writes, private cache boundaries and existing domain validation.

## Access requests sent

Sent from the owner's connected Gmail with explicit permission on 27 November 2026. No fees or agreements accepted.

| Recipient | Request | State |
| --- | --- | --- |
| sales@globaldatafeeds.in | NSE/BSE catalogue, quotes, history, options/OI; public and signed-in display rights, paper trading, retention, derived analytics, startup pricing, sandbox/delayed-data access and Cloudflare compatibility | Sent; response required |
| support@upstox.com | Current business onboarding eligibility, read-only account evidence, sandbox, security review and required documents | Sent; response required |

Recipient sources: https://globaldatafeeds.in/contact-us/ and https://upstox.com/developer/api-documentation/api-usage-policy/ . The latter currently states new Business API onboarding is paused. An enquiry is not approval or a market-data entitlement.

## Release blocker

PR #256 CI run 46042842895 was retried again; verify and customer-auth jobs failed with no test steps/log URLs. Cause remains unconfirmed. Keep release checks enabled and validate a Cloudflare preview before merging. Owner/account support may be needed to inspect GitHub Actions account billing, quotas or policy notices; these are diagnostic possibilities, not a confirmed cause.

## Backup acceptance

The isolated test compiles the actual current domain and draft modules, then exercises round-trip restoration, no-op retries, existing-note preservation, 16 malformed/invalid payload classes, failed writes and capacity rejection. Browser assertions cover download/restore/retry/invalid-file preservation and 360px restoration; execution of those assertions remains pending a working browser rehearsal runner.
