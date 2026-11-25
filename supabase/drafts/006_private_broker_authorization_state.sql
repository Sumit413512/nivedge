-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Private one-time broker authorization state only. Review and rehearse before promotion.
-- No stored provider credentials, live authorization, or new privileges. Rollback by default.
begin;

create table private.broker_authorization_states (
  digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  provider_code text not null check(provider_code in ('zerodha_kite','upstox','dhanhq_partner')),
  issued_at_ms bigint not null check(issued_at_ms between 0 and 9007199254440991),
  expires_at_ms bigint not null check(expires_at_ms=issued_at_ms+300000)
);
alter table private.broker_authorization_states enable row level security;
revoke all on table private.broker_authorization_states from public,anon,authenticated,service_role;
create index broker_authorization_states_session_idx on private.broker_authorization_states(session_id);
create index broker_authorization_states_user_idx on private.broker_authorization_states(user_id);
create index broker_authorization_states_expiry_idx on private.broker_authorization_states(expires_at_ms);

-- Server-only invocation, with a freshly authenticated caller identity supplied by
-- the trusted service. No browser-accessible function or SECURITY DEFINER.
create function private.issue_broker_authorization_state(p_digest text,p_user uuid,p_session uuid,p_provider text,p_issued bigint,p_expiry bigint)
returns boolean language sql security invoker set search_path='' as $$
  with stamp as materialized (select floor(extract(epoch from clock_timestamp())*1000)::bigint as ms),
  live_session as materialized (
    select s.id from auth.sessions s join auth.users u on u.id=s.user_id cross join stamp
    where s.id=p_session and s.user_id=p_user and u.is_anonymous is not true
      and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
      and (s.not_after is null or s.not_after>clock_timestamp())
      and p_issued between stamp.ms-10000 and stamp.ms and p_expiry=p_issued+300000
    for share of s,u
  ), inserted as (
    insert into private.broker_authorization_states(digest,user_id,session_id,provider_code,issued_at_ms,expires_at_ms)
    select p_digest,p_user,p_session,p_provider,p_issued,p_expiry from live_session
    on conflict(digest) do nothing returning digest
  ) select exists(select 1 from inserted);
$$;
revoke all on function private.issue_broker_authorization_state(text,uuid,uuid,text,bigint,bigint) from public,anon,authenticated,service_role;

create function private.consume_broker_authorization_state(p_digest text,p_user uuid,p_session uuid,p_provider text,p_now bigint)
returns table(digest text,"userId" text,"sessionId" text,"providerCode" text,"issuedAtMs" text,"expiresAtMs" text)
language sql security invoker set search_path='' as $$
  with stamp as materialized (select floor(extract(epoch from clock_timestamp())*1000)::bigint as ms),
  live_session as materialized (
    select s.id from auth.sessions s join auth.users u on u.id=s.user_id cross join stamp
    where s.id=p_session and s.user_id=p_user and u.is_anonymous is not true
      and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
      and (s.not_after is null or s.not_after>clock_timestamp())
      and p_now between stamp.ms-10000 and stamp.ms
    for share of s,u
  ), removed as (
    delete from private.broker_authorization_states a using live_session,stamp
    where a.digest=p_digest and a.user_id=p_user and a.session_id=live_session.id
      and a.provider_code=p_provider and a.issued_at_ms<=p_now and a.expires_at_ms>stamp.ms
    returning a.*
  )
  select r.digest,r.user_id::text,r.session_id::text,r.provider_code,r.issued_at_ms::text,r.expires_at_ms::text from removed r;
$$;
revoke all on function private.consume_broker_authorization_state(text,uuid,uuid,text,bigint) from public,anon,authenticated,service_role;

-- Expired rows require a future approved maintenance job. Do not schedule it now.
rollback;
