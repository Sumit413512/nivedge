# Cookie and Tracking Inventory v0.1

## Current controlled public shell
No Nivedge-owned marketing analytics or advertising cookies are intentionally implemented in source at this stage. Authentication is not yet active in the product UI.

## Expected strictly necessary categories
When Supabase Auth is implemented, session/authentication cookies may be required by the approved SSR session architecture. Exact cookie names/attributes must be inventoried from the implemented auth configuration, not guessed here.

Security/session controls may also require short-lived state/PKCE/CSRF-related values depending on the final auth/broker OAuth implementations.

## Non-essential tracking
Product analytics, session replay, advertising, attribution or experimentation SDKs are NOT approved by this document. Any addition requires:
- purpose and legal basis/consent analysis;
- exact cookie/local-storage identifiers;
- retention and processor/subprocessor details;
- data fields transmitted;
- consent/opt-out behavior where applicable;
- privacy policy and cookie inventory update;
- performance/security review.

## Prohibited tracking content
Never place broker tokens, account IDs, order/fill details, KYC/PAN data, legal-consent payloads or execution parameters in analytics cookies/URLs.

## Release verification
Inspect browser storage, response `Set-Cookie` headers, loaded third-party scripts and network calls on the real production domain. The final inventory must reflect observed behavior, not only source intent.