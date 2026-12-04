import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sql } from "./fixtures.mjs";

const assertions = readFileSync("supabase/tests/durable_market_monitoring_rehearsal.sql", "utf8");
assert.equal(sql(`begin;\n${assertions}\nrollback;`), "");
assert.equal(sql(`
  select (to_regclass('public.market_watchlist_items') is not null
    and to_regclass('public.market_price_alerts') is not null
    and to_regtype('public.market_monitor_instrument') is not null
    and not exists (
      select from auth.users where id in (
        '84000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000002'
      )
    ))::text;
`), "true");
console.log("Promoted market monitoring storage passed owner isolation, quotas, immutable terms and residue checks.");
