import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sql } from "./fixtures.mjs";

const draft = readFileSync("supabase/drafts/029_durable_watchlists_and_price_alerts.sql", "utf8");
const assertions = readFileSync("supabase/tests/durable_market_monitoring_rehearsal.sql", "utf8");
assert.match(draft, /\nrollback;\s*$/i, "The watchlist draft must end in a rollback.");
assert.equal(sql(draft.replace(/\nrollback;\s*$/i, () => `\n${assertions}\nrollback;\n`)), "");
assert.equal(sql(`
  select (to_regclass('public.market_watchlist_items') is null
    and to_regclass('public.market_price_alerts') is null
    and to_regtype('public.market_monitor_instrument') is null
    and not exists (
      select from auth.users where id in (
        '84000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000002'
      )
    ))::text;
`), "true");
console.log("Durable market monitoring storage rehearsal passed, including rollback without fixture residue.");
