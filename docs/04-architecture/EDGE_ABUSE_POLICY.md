# Development private mutation abuse policy

Status: implementation and fixture tests; activation not authorized or verified. Existing deployment remains unchanged by default.

The Worker intercepts only development profile/paper POST requests before the OpenNext handler. Existing authentication, origin validation, request-size limits, RLS and mutation authorization remain mandatory. The opt-in setting NIVEDGE_EDGE_ABUSE_ENABLED must equal true and the NIVEDGE_PRIVATE_MUTATION_LIMIT rate-limit binding must exist. Missing/malformed/timeout decisions deny with 503; exhausted allowance returns 429 and Retry-After. No caller-supplied forwarded IP or user identifier is accepted. Raw IP is used as a coarse transient provider key, not logged by this code. Shared IPs can affect legitimate users.

Cloudflare Rate Limiting bindings are approximate and location-local: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/. They are not global financial quotas or exact accounting. A later verified-identity and tenant-scoped limiter must provide stronger protection for sensitive operations.

Activation checklist: verify account plan/charges and an unused NIVEDGE-only namespace, pick a development-only generous cap with 60-second period, ensure trusted edge request provenance, add the binding and explicit flag in reviewed config, verify private previews and stable route in controlled fixtures, measure false positives, monitor 429/503, and test rollback. Do not share namespace or keys with PlaceAI. Disable the feature flag to roll back. No account mutation or billing change has been made by this PR.
