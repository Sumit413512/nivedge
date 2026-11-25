-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Disposable fixture-only PostgreSQL CAS store; no provider data or runtime grants.
begin;
create table private.fixture_execution_records (
 id text primary key check(id ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 owner text not null check(owner ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 revision bigint not null check(revision between 1 and 9007199254740991),
 dispatches integer not null check(dispatches in (0,1)),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=65536),
 check((body#>>'{intent,id}') is not distinct from id),
 check((body#>>'{intent,userId}') is not distinct from owner),
 check((body->>'revision') is not distinct from revision::text),
 check((body->>'dispatches') is not distinct from dispatches::text),
 check((body#>>'{confirmation,intentId}') is not distinct from id),
 check((body#>>'{confirmation,userId}') is not distinct from owner),
 check(jsonb_typeof(body->'intent')='object' and jsonb_typeof(body->'confirmation')='object' and jsonb_typeof(body#>'{intent,orderDraft}')='object'),
 check(coalesce(body#>>'{intent,orderDraftVersion}','') ~ '^[1-9][0-9]{0,15}
 check(coalesce(body#>>'{intent,brokerConnectionId}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check(coalesce(body#>>'{intent,opportunityVersionId}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check(coalesce(body#>>'{confirmation,id}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check(coalesce((dispatches=0 and revision=1 and body#>>'{intent,status}'='confirmed' and not (body?'attempt') and not ((body->'confirmation')?'consumedAt'))
 or (dispatches=1 and revision>=2 and coalesce(body#>>'{attempt,id}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$' and body#>>'{confirmation,consumedAt}' is not null),false))
);
alter table private.fixture_execution_records enable row level security;
revoke all on table private.fixture_execution_records from public,anon,authenticated,service_role;
create function private.read_fixture_execution_record(p_owner text,p_id text)
returns jsonb language sql security invoker set search_path='' as $$
 select body from private.fixture_execution_records where owner=p_owner and id=p_id;
$$;
create function private.cas_fixture_execution_record(p_owner text,p_id text,p_expected bigint,p_body jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n bigint; d integer; affected integer;
begin
 if p_expected is null or p_expected<0 or p_expected>=9007199254740991 or p_body is null or jsonb_typeof(p_body)<>'object' or octet_length(p_body::text)>65536 then return false;end if;
 if p_body#>>'{intent,userId}' is distinct from p_owner or p_body#>>'{intent,id}' is distinct from p_id or p_body->>'revision' is distinct from (p_expected+1)::text then return false;end if;
 n:=p_expected+1;d:=(p_body->>'dispatches')::integer;
 if p_expected=0 then
 insert into private.fixture_execution_records(id,owner,revision,dispatches,body) values(p_id,p_owner,n,d,p_body) on conflict(id) do nothing;
 else
 update private.fixture_execution_records set revision=n,dispatches=d,body=p_body where id=p_id and owner=p_owner and revision=p_expected and dispatches<=d
 and (body#>>'{intent,brokerConnectionId}') is not distinct from (p_body#>>'{intent,brokerConnectionId}')
 and (body#>>'{intent,opportunityVersionId}') is not distinct from (p_body#>>'{intent,opportunityVersionId}')
 and (body#>>'{confirmation,id}') is not distinct from (p_body#>>'{confirmation,id}')
 and (body#>'{intent,orderDraft}') is not distinct from (p_body#>'{intent,orderDraft}')
 and (dispatches=0 or (body#>>'{attempt,id}') is not distinct from (p_body#>>'{attempt,id}'));
 end if;
 get diagnostics affected=row_count;return affected=1;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then return false;
end;$$;
revoke all on function private.read_fixture_execution_record(text,text),private.cas_fixture_execution_record(text,text,bigint,jsonb) from public,anon,authenticated,service_role;
rollback;
),
 check((body#>>'{confirmation,orderDraftVersion}') is not distinct from (body#>>'{intent,orderDraftVersion}')),
 check(coalesce(body#>>'{intent,brokerConnectionId}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check(coalesce(body#>>'{intent,opportunityVersionId}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check(coalesce(body#>>'{confirmation,id}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$'),
 check((dispatches=0 and revision=1 and body#>>'{intent,status}'='confirmed' and not (body?'attempt') and not ((body->'confirmation')?'consumedAt'))
 or (dispatches=1 and revision>=2 and coalesce(body#>>'{attempt,id}','') ~ '^fixture-[A-Za-z0-9_-]{1,80}$' and body#>>'{confirmation,consumedAt}' is not null))
);
alter table private.fixture_execution_records enable row level security;
revoke all on table private.fixture_execution_records from public,anon,authenticated,service_role;
create function private.read_fixture_execution_record(p_owner text,p_id text)
returns jsonb language sql security invoker set search_path='' as $$
 select body from private.fixture_execution_records where owner=p_owner and id=p_id;
$$;
create function private.cas_fixture_execution_record(p_owner text,p_id text,p_expected bigint,p_body jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n bigint; d integer; affected integer;
begin
 if p_expected is null or p_expected<0 or p_expected>=9007199254740991 or p_body is null or jsonb_typeof(p_body)<>'object' or octet_length(p_body::text)>65536 then return false;end if;
 if p_body#>>'{intent,userId}' is distinct from p_owner or p_body#>>'{intent,id}' is distinct from p_id or p_body->>'revision' is distinct from (p_expected+1)::text then return false;end if;
 n:=p_expected+1;d:=(p_body->>'dispatches')::integer;
 if p_expected=0 then
 insert into private.fixture_execution_records(id,owner,revision,dispatches,body) values(p_id,p_owner,n,d,p_body) on conflict(id) do nothing;
 else
 update private.fixture_execution_records set revision=n,dispatches=d,body=p_body where id=p_id and owner=p_owner and revision=p_expected and dispatches<=d
 and (body#>>'{intent,brokerConnectionId}') is not distinct from (p_body#>>'{intent,brokerConnectionId}')
 and (body#>>'{intent,opportunityVersionId}') is not distinct from (p_body#>>'{intent,opportunityVersionId}')
 and (body#>>'{confirmation,id}') is not distinct from (p_body#>>'{confirmation,id}')
 and (body#>'{intent,orderDraft}') is not distinct from (p_body#>'{intent,orderDraft}')
 and (dispatches=0 or (body#>>'{attempt,id}') is not distinct from (p_body#>>'{attempt,id}'));
 end if;
 get diagnostics affected=row_count;return affected=1;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then return false;
end;$$;
revoke all on function private.read_fixture_execution_record(text,text),private.cas_fixture_execution_record(text,text,bigint,jsonb) from public,anon,authenticated,service_role;
rollback;
