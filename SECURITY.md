# Security Policy — Pre-Build

Nivedge currently has no production application release. Security defects must not be reported as fixed until behavior is verified.

Permanent controls:
- never commit credentials or `.env` values;
- never expose privileged Supabase/service-role credentials to a browser;
- enforce authorization server-side;
- require RLS for client-accessible user data;
- validate untrusted input server-side;
- use migrations for database DDL;
- review dependency, secret, auth, storage, logging, email, webhook, cache, CORS, CSP and DNS risk before production;
- preserve rollback paths for production changes.
