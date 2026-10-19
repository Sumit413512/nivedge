# M001 database rehearsal

Generate the executable SQL with Node 22 or later:

```sh
node scripts/m001-rehearsal.mjs pnnnujpxugsuiqmcatcz /tmp/m001-rls.sql
```

Generation performs no network activity. The project argument is a required allowlist check, not a database connection or proof of the eventual execution target. Reconfirm the connector project identity immediately before sending SQL.

The reviewed development-only setup is the exact M001 draft, through the DDL migration tool. Run the generated SQL against that candidate using the SQL tool. It creates three transaction-only Auth identities, two organizations and synthetic compliance/legal fixtures. All 39 matrix cases become 49 SQL assertions because every combined mutation case tests INSERT, UPDATE and DELETE separately. Seventeen additional controls prove service-role fixture access and unfiltered cross-organization isolation.

Each assertion checks the actual database role and `auth.uid()`. Expected denials require either exactly zero rows or the specific permission/unique-constraint SQLSTATE. Other errors fail the run. A deliberate caught exception rolls back each individual assertion's writes; the final ROLLBACK removes all fixture identities and data. The output contains every assertion result. This tests database roles and policies, not browser sign-in, JWT signature validation or HTTP API behavior.

Inspect table/policy/grant/trigger/index inventory and advisors while the candidate exists. Then remove only the seven rehearsal-owned tables, the draft trigger function and the newly created empty private schema, using explicit dependency order and no CASCADE. Verify baseline restoration and repeat the full setup/test/cleanup cycle. Development migration receipts may remain; they are rehearsal history, not source migration promotion. The source draft remains outside `supabase/migrations/` and no application connection is enabled.

Never run against PlaceAI or production. Never reset the project, remove managed schemas, grant extra application privileges or expose a privileged helper to make a test pass.
