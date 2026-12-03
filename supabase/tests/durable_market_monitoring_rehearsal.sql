-- Execute after the draft DDL and before its final rollback.
insert into auth.users (id) values
  ('84000000-0000-4000-8000-000000000001'),
  ('84000000-0000-4000-8000-000000000002');

do $test$
declare
  alice constant uuid := '84000000-0000-4000-8000-000000000001';
  bob constant uuid := '84000000-0000-4000-8000-000000000002';
  alert constant uuid := '84000000-0000-4000-8000-000000000003';
  affected integer;
  invalid_target numeric;
begin
  assert not has_table_privilege('anon', 'public.market_watchlist_items', 'select');
  assert not has_table_privilege('anon', 'public.market_price_alerts', 'select');
  assert not has_table_privilege('service_role', 'public.market_price_alerts', 'select');
  assert not has_column_privilege('authenticated', 'public.market_price_alerts', 'user_id', 'insert');
  assert not has_column_privilege('authenticated', 'public.market_price_alerts', 'created_at', 'insert');
  assert not has_column_privilege('authenticated', 'public.market_price_alerts', 'target', 'update');

  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'is_anonymous', false)::text, true);
  set local role authenticated;
  insert into public.market_watchlist_items (instrument_key) values ('NIFTY');
  insert into public.market_watchlist_items (instrument_key) values ('NIFTY') on conflict do nothing;
  assert (select count(*) from public.market_watchlist_items where user_id = alice) = 1;

  insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
    values (alert, 'crypto:spot:XRPUSD', 'above', 0.12345678, 1);
  update public.market_price_alerts set enabled = false where alert_id = alert;
  insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
    values (alert, 'crypto:spot:XRPUSD', 'above', 0.12345678, 2)
    on conflict (user_id, alert_id) do nothing;
  assert (select count(*) from public.market_price_alerts) = 1;
  assert (select user_id = alice and not enabled and target = 0.12345678 and slot = 1
    from public.market_price_alerts where alert_id = alert);

  begin
    insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
      values (gen_random_uuid(), 'NIFTY', 'above', 20000, 1);
    raise exception 'Duplicate alert slot succeeded';
  exception when unique_violation then null;
  end;

  for invalid_target in select unnest(array[0, -1, 1000000000001, 'NaN'::numeric, 'Infinity'::numeric, 0.0000000000000000001])
  loop
    begin
      insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
        values (gen_random_uuid(), 'NIFTY', 'above', invalid_target, 2);
      raise exception 'Invalid alert target succeeded';
    exception when check_violation then null;
    end;
  end loop;

  begin
    insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
      values (gen_random_uuid(), 'NIFTY', 'above', 20000, 101);
    raise exception 'Alert slot outside the quota succeeded';
  exception when check_violation then null;
  end;

  begin
    insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
      values (gen_random_uuid(), 'NIFTY', 'crosses', 20000, 2);
    raise exception 'Unknown alert direction succeeded';
  exception when check_violation then null;
  end;

  begin
    insert into public.market_watchlist_items (instrument_key) values ('UNKNOWN');
    raise exception 'Unknown instrument succeeded';
  exception when invalid_text_representation then null;
  end;

  begin
    update public.market_price_alerts set target = 100 where alert_id = alert;
    raise exception 'Editing immutable alert terms succeeded';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', bob, 'is_anonymous', false)::text, true);
  assert (select count(*) from public.market_watchlist_items) = 0;
  assert (select count(*) from public.market_price_alerts) = 0;
  update public.market_price_alerts set enabled = true where user_id = alice;
  get diagnostics affected = row_count;
  assert affected = 0;
  delete from public.market_price_alerts where user_id = alice;
  get diagnostics affected = row_count;
  assert affected = 0;
  delete from public.market_watchlist_items where user_id = alice;
  get diagnostics affected = row_count;
  assert affected = 0;

  -- Both the watch key and the retry ID can be shared across distinct owners.
  insert into public.market_watchlist_items (instrument_key) values ('NIFTY');
  insert into public.market_price_alerts (alert_id, instrument_key, direction, target, slot)
    values (alert, 'NIFTY', 'below', 20000, 1);
  assert (select count(*) from public.market_price_alerts where user_id = bob) = 1;
  delete from public.market_price_alerts where alert_id = alert;
  assert (select count(*) from public.market_watchlist_items) = 1;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'is_anonymous', true)::text, true);
  assert (select count(*) from public.market_watchlist_items) = 0;
  assert (select count(*) from public.market_price_alerts) = 0;
  begin
    insert into public.market_watchlist_items (instrument_key) values ('BANKNIFTY');
    raise exception 'Anonymous Auth user wrote a watch item';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'is_anonymous', false)::text, true);
  delete from public.market_watchlist_items where instrument_key = 'NIFTY';
  assert (select count(*) from public.market_price_alerts where user_id = alice) = 1;
  insert into public.market_watchlist_items (instrument_key) values ('NIFTY');

  reset role;
  delete from auth.users where id = alice;
  assert (select count(*) from public.market_price_alerts) = 0;
  assert (select count(*) from public.market_watchlist_items where user_id = alice) = 0;
  assert (select count(*) from public.market_watchlist_items where user_id = bob) = 1;
end
$test$;
