import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sql} from "./fixtures.mjs";
const test=readFileSync("supabase/tests/restricted_broker_runtime_rehearsal.sql","utf8");
assert.equal(sql("begin;\n"+test),"26");
const amr=readFileSync("supabase/tests/restricted_broker_runtime_amr_rehearsal.sql","utf8");
assert.equal(sql("begin;\n"+amr),"29");
assert.equal(sql("select (exists(select 1 from pg_roles where rolname='nivedge_broker_runtime' and not rolcanlogin and not rolbypassrls and not rolsuper) and (select count(*) from auth.users)=0 and (select count(*) from auth.sessions)=0 and (select count(*) from private.broker_read_connections)=0 and (select count(*) from private.broker_read_credentials)=0 and (select count(*) from private.broker_evidence_captures)=0 and not exists(select 1 from unnest(array['anon','authenticated','service_role']) r where pg_has_role(r,'nivedge_broker_runtime','MEMBER')))::text;"),"true");
console.log("Promoted restricted runtime: 26 baseline and 29 AMR-order/session/credential/capture/receipt/disconnect assertions passed; no login, no client memberships and zero fixture rows.");
