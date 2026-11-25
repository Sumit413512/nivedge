import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sql} from "./fixtures.mjs";
assert.equal(sql(readFileSync("supabase/tests/broker_expiry_maintenance_rehearsal.sql","utf8")),"17");
assert.equal(sql("select ((select count(*) from auth.users)=0 and (select count(*) from auth.sessions)=0 and (select count(*) from private.broker_read_credentials)=0 and (select count(*) from private.broker_authorization_states)=0)::text;"),"true");
assert.deepEqual(JSON.parse(sql("select private.cleanup_expired_broker_material(100)::text;")),{expiredStatesRemoved:0,expiredCredentialsRemoved:0});
console.log("Broker expiry maintenance: 17 bounded cleanup, live-data retention, revision and privilege assertions passed; zero fixture residue.");
