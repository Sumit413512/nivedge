# Nivedge Issue Register

Last updated: 2026-09-04

| ID | GitHub issue | Severity | State | Summary |
|---|---:|---:|---|---|
| ISS-001 | #1 | High / Gate-blocking | OPEN | Authoritative product purpose, primary user and JTBD absent; Gate 0 cannot pass. |
| ISS-002 | #2 | High | OPEN | Vercel deployment reports success, but live inspection is blocked by connector scope authorization. |
| ISS-003 | #3 | Medium | CLOSED | Reproducible npm lockfile committed; CI now uses `npm ci`; run #15 passed. |

## ISS-002 root-cause evidence
- Vercel Git status reports successful deployment for current verified source.
- Direct Vercel API access returns HTTP 403 for scope `skj1200519-gmailcoms-projects`.
- Vercel identifies the underlying team as `team_kvt31mD1zHepHjaaB2b0uyAR` and explicitly requires re-authentication to that scope or credentials with access.
- This is an integration authorization blocker, not evidence of a failed Next.js build.

## ISS-003 repair evidence
- A successful GitHub Actions run generated the npm lockfile from the exact pinned `package.json` dependency set.
- The generated `package-lock.json` uses lockfileVersion 3 and matches the pinned root dependency/devDependency versions.
- The temporary workflow write permission was removed after the lockfile commit.
- CI now uses read-only `contents` permission, Node 22, npm cache and `npm ci --ignore-scripts`.
- CI run #15 completed successfully.

## Gmail operations evidence
- A `Nivedge` Gmail label exists.
- Existing messages matching `Nivedge OR nivedge` were labeled; 1 message matched.
- No messages were archived, deleted, forwarded, drafted or sent.
