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
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); sc uuid:=gen_random_uuid();
  d text:=repeat('a',64); d2 text:=repeat('b',64); d3 text:=repeat('c',64); d4 text:=repeat('d',64);
  ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
  checks integer:=0;
begin
  insert into auth.users(id,raw_app_meta_data) values(a,'{"nivedge_development":true}'),(b,'{"nivedge_development":true}'),(c,'{}');
  insert into auth.sessions(id,user_id,created_at,updated_at) values(sa,a,now(),now()),(sb,b,now(),now()),(sc,c,now(),now());
  if not private.issue_broker_authorization_state(d,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'issue failed';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'duplicate state';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,b,sa,'zerodha_kite',ms,ms+300000) then raise exception 'wrong session owner';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,c,sc,'zerodha_kite',ms,ms+300000) then raise exception 'unapproved user';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d2,a,sa,'zerodha_kite',ms-20000,ms+280000) then raise exception 'old clock accepted';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,b,sb,'zerodha_kite',ms)) then raise exception 'wrong owner consume';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'upstox',ms)) then raise exception 'wrong provider consume';end if;checks:=checks+1;
  if not exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'zerodha_kite',ms) r where r.digest=d and r."userId"=a::text and r."sessionId"=sa::text and r."issuedAtMs"=ms::text) then raise exception 'consume failed';end if;checks:=checks+1;
  if exists(select 1 from private.consume_broker_authorization_state(d,a,sa,'zerodha_kite',ms)) then raise exception 'replay accepted';end if;checks:=checks+1;
  insert into private.broker_authorization_states values(d2,a,sa,'zerodha_kite',ms-300001,ms-1);
  if exists(select 1 from private.consume_broker_authorization_state(d2,a,sa,'zerodha_kite',ms)) then raise exception 'expired state accepted';end if;checks:=checks+1;
  if not private.issue_broker_authorization_state(d3,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'second issue failed';end if;
  update auth.users set raw_app_meta_data='{}' where id=a;
  if exists(select 1 from private.consume_broker_authorization_state(d3,a,sa,'zerodha_kite',ms)) then raise exception 'revoked approval accepted';end if;checks:=checks+1;
  update auth.users set raw_app_meta_data='{"nivedge_development":true}' where id=a;
  update auth.sessions set not_after=now()-interval '1 second' where id=sa;
  if exists(select 1 from private.consume_broker_authorization_state(d3,a,sa,'zerodha_kite',ms)) then raise exception 'expired session accepted';end if;checks:=checks+1;
  delete from auth.sessions where id=sa;
  if exists(select 1 from private.broker_authorization_states where session_id=sa) then raise exception 'session deletion did not remove state';end if;checks:=checks+1;
  if private.issue_broker_authorization_state(d4,a,sa,'zerodha_kite',ms,ms+300000) then raise exception 'deleted session accepted';end if;checks:=checks+1;
  if not (select relrowsecurity from pg_class where oid='private.broker_authorization_states'::regclass) then raise exception 'RLS missing';end if;checks:=checks+1;
  if exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name where has_table_privilege(role_name,'private.broker_authorization_states','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(role_name,'private.issue_broker_authorization_state(text,uuid,uuid,text,bigint,bigint)','EXECUTE') or has_function_privilege(role_name,'private.consume_broker_authorization_state(text,uuid,uuid,text,bigint)','EXECUTE')) then raise exception 'client privilege exposed';end if;checks:=checks+1;
  perform set_config('nivedge.broker_state_checks',checks::text,true);
end;
$test$;
select current_setting('nivedge.broker_state_checks')::int as broker_state_assertions_passed;
rollback;