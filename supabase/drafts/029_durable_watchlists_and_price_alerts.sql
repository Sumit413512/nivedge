-- DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Rehearse on disposable PostgreSQL only. The entire transaction rolls back.
begin;

create type public.market_monitor_instrument as enum (
  'NIFTY', 'BANKNIFTY', 'FINNIFTY',
  'crypto:spot:BTCUSD', 'crypto:spot:ETHUSD', 'crypto:spot:SOLUSD', 'crypto:spot:XRPUSD',
  'crypto:perpetual:BTCUSD', 'crypto:perpetual:ETHUSD', 'crypto:perpetual:SOLUSD', 'crypto:perpetual:XRPUSD'
);
revoke all on type public.market_monitor_instrument from public, anon, authenticated, service_role;
grant usage on type public.market_monitor_instrument to authenticated;

create table public.market_watchlist_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  instrument_key public.market_monitor_instrument not null,
  created_at timestamptz not null default now(),
  primary key (user_id, instrument_key)
);

create table public.market_price_alerts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  alert_id uuid not null,
  instrument_key public.market_monitor_instrument not null,
  direction text not null check (direction in ('above', 'below')),
  target numeric not null check (
    target > 0 and target <= 1000000000000 and scale(target) <= 18
  ),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  -- Unique slots enforce the 100-definition ceiling even on concurrent inserts.
  slot smallint not null check (slot between 1 and 100),
  primary key (user_id, alert_id),
  unique (user_id, slot)
);

revoke all on table public.market_watchlist_items, public.market_price_alerts
  from public, anon, authenticated, service_role;

grant select, delete on table public.market_watchlist_items, public.market_price_alerts
  to authenticated;
grant insert (instrument_key) on table public.market_watchlist_items to authenticated;
grant insert (alert_id, instrument_key, direction, target, enabled, slot)
  on table public.market_price_alerts to authenticated;
grant update (enabled) on table public.market_price_alerts to authenticated;

alter table public.market_watchlist_items enable row level security;
alter table public.market_price_alerts enable row level security;

create policy market_watchlist_owner on public.market_watchlist_items
  for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' = 'false')
  with check (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' = 'false');

create policy market_price_alert_owner on public.market_price_alerts
  for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' = 'false')
  with check (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'is_anonymous' = 'false');

rollback;
