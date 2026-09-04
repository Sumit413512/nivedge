# Third-Party Service Inventory v0.1

## Active / approved platform services
### GitHub
Purpose: private source control, issues, CI/CD checks, dependency automation.
Data: source/docs; CI metadata. Secrets should not be committed.

### Vercel
Purpose: canonical web build/deployment/hosting, preview/production delivery, domain/TLS/runtime capability.
State: deployment success visible through GitHub; connected integration currently lacks project team-scope access for direct live inspection.

### Supabase
Purpose: designated PostgreSQL/Auth/Storage backend platform.
State: assigned project healthy; product schema not yet applied.
Data classification: will include personal/trading/evidence data; RLS/least privilege mandatory.

### Gmail
Purpose: human/business operations correspondence only at baseline.
State: connected; not approved as application transactional mail engine.

## Candidate / not yet contractually approved
### Broker APIs
Technical candidates researched: Upstox, Zerodha Kite Connect and DhanHQ/partner APIs. Final initial providers require commercial/app approval, capability review, token lifecycle, sandbox/UAT and regulatory/exchange/algo-term review.

### Market data
Provider/exchange entitlement TBD. User-scoped broker data is not automatically a platform redistribution license.

### Transactional email
Provider TBD. Selection must support authenticated sending domain, SPF/DKIM/DMARC, bounce/complaint handling and environment separation.

### Observability / error monitoring
Provider TBD. Must support sensitive-field redaction and India/privacy assessment.

### PaRRVA / regulatory verification
Potential future integration/operational process; not currently claimed as integrated.

## Excluded
Cloudflare is not part of the active Nivedge deployment architecture unless explicitly reintroduced by a later decision.

## Onboarding rule
Before adding a processor/provider, record purpose, data categories, regions, credentials, retention, subprocessor/privacy terms, failure mode, exit/portability plan, cost owner and production approval.