# Nivedge Issue Register

Last updated: 2026-09-04

| ID | GitHub issue | Severity | State | Summary |
|---|---:|---:|---|---|
| ISS-001 | #1 | High / Gate-blocking | CLOSED | Product purpose/primary user/JTBD supplied; Gate 0 passed and Gate 1 architecture committed. |
| ISS-002 | #2 | High | OPEN | Vercel deployment succeeds, but live inspection is blocked by connector team-scope authorization. |
| ISS-003 | #3 | Medium | CLOSED | Reproducible npm lockfile committed; CI uses deterministic `npm ci`. |
| ISS-006 | #6 | High / Production-blocking | OPEN | SEBI operating model, platform regulatory status, performance-claim policy and execution agency require qualified legal/compliance sign-off. |
| ISS-007 | #7 | High / Production-blocking | OPEN | Production broker agreements, market-data entitlement and Vercel live-access authorization remain external dependencies. |

## ISS-001 resolution
- Authoritative Nivedge product definition received 2026-09-04.
- Gate 0 rerun as PASS WITH OPEN legal/commercial decisions.
- Product vision, PRD, personas/JTBD, feature architecture, IA, compliance research, broker architecture, data model, auth/RLS/API plans and test strategy committed in `5c8e0093619a931e8c8a7478b91cfe9e12c26327`.

## ISS-002 root cause
- GitHub Vercel deployment status is successful.
- Vercel API returns HTTP 403 for scope `skj1200519-gmailcoms-projects` / team `team_kvt31mD1zHepHjaaB2b0uyAR`.
- Vercel requires re-authentication/credentials with access to that scope.
- This blocks real browser, console/network, runtime-log and screenshot acceptance; it is not evidence of a source build failure.

## ISS-003 resolution
- Lockfile v3 was generated from the pinned dependency graph and committed.
- One-time workflow write permission was removed.
- CI runs with read-only contents permission, Node 22, npm cache and `npm ci --ignore-scripts`.

## ISS-006 operating boundary until legal sign-off
- Actionable Indian-securities experts are restricted to appropriately registered/permitted persons/entities.
- No discretionary/expert-controlled trade execution.
- MVP live orders require explicit user confirmation.
- Broker-derived evidence is not labelled as PaRRVA/SEBI performance verification.

## Gmail operations evidence
- `Nivedge` Gmail label exists and contains the matching project notification found during audit.
- No messages were archived, deleted, forwarded, drafted or sent by the build process.
