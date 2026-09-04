# Nivedge Issue Register

Last updated: 2026-09-04

| ID | GitHub issue | Severity | State | Summary |
|---|---:|---:|---|---|
| ISS-001 | #1 | High / Gate-blocking | OPEN | Authoritative product purpose, primary user and JTBD absent; Gate 0 cannot pass. |
| ISS-002 | #2 | High | OPEN | Vercel deployment exists and reports success, but live verification is blocked by 403. |
| ISS-003 | #3 | Medium | OPEN | `package-lock.json` is not committed; reproducible install hardening remains pending. |

## Attempt evidence
- Lockfile generation was attempted with the pinned `package.json` using `npm install --package-lock-only --ignore-scripts` in the current execution environment.
- The registry operation timed out, so no lockfile was fabricated or committed.
- CI remains green using the current bootstrap install path; this is not accepted as a substitute for a committed lockfile.

## Gmail operations evidence
- A `Nivedge` Gmail label was created.
- Existing messages matching `Nivedge OR nivedge` were labeled; 1 message matched.
- No messages were archived, deleted, forwarded, drafted or sent.
