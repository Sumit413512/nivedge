-- NIVEDGE Development only. Signed AMR freshness by timestamp, not array position.
begin;
create or replace function private.broker_runtime_session_ok(p_owner uuid,p_session uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare claims jsonb:=auth.jwt(); epoch_ms numeric; t numeric; expiry numeric;
begin
 if auth.uid() is distinct from p_owner or claims->>'session_id' is distinct from p_session::text
   or claims->>'aal' is distinct from 'aal2' or claims->'is_anonymous'='true'::jsonb
   or claims#>'{app_metadata,nivedge_development}' is distinct from 'true'::jsonb
   or jsonb_typeof(claims->'exp') is distinct from 'number' or jsonb_typeof(claims->'amr') is distinct from 'array'
 then return false;end if;
 if jsonb_array_length(claims->'amr') not between 1 and 32 then return false;end if;
 epoch_ms:=extract(epoch from clock_timestamp());
 if exists(select 1 from jsonb_array_elements(claims->'amr') v where jsonb_typeof(v) is distinct from 'object'
   or jsonb_typeof(v->'method') is distinct from 'string' or jsonb_typeof(v->'timestamp') is distinct from 'number') then return false;end if;
 if exists(select 1 from jsonb_array_elements(claims->'amr') v where (v->>'timestamp')::numeric<>trunc((v->>'timestamp')::numeric)
   or (v->>'timestamp')::numeric<0 or (v->>'timestamp')::numeric>floor(epoch_ms)+30) then return false;end if;
 select max((v->>'timestamp')::numeric) into t from jsonb_array_elements(claims->'amr') v;
 expiry:=(claims->>'exp')::numeric;
 if t is null or expiry<>trunc(expiry) or t+600<=epoch_ms or expiry<=epoch_ms
   or not exists(select 1 from jsonb_array_elements(claims->'amr') v where v->>'method'='totp' and (v->>'timestamp')::numeric=t) then return false;end if;
 perform 1 from auth.sessions s join auth.users u on u.id=s.user_id
 where s.id=p_session and s.user_id=p_owner and s.aal='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
 and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
 and (u.banned_until is null or u.banned_until<=clock_timestamp()) for share of s,u;
 return found;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end;$$;
revoke all on function private.broker_runtime_session_ok(uuid,uuid) from public,anon,authenticated,service_role,nivedge_broker_runtime;
commit;
