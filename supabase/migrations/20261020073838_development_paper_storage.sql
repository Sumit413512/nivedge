-- NIVEDGE development-only vertical slice: M002 audit/capability, M004 immutable
-- source-version dependency and M006 saved paper plans/journal. No live execution.
begin;

create table private.development_paper_access (
  user_id uuid primary key references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  granted_at timestamptz not null default now(),
  constraint development_paper_access_window check (expires_at > granted_at)
);
create table private.paper_source_versions (
  id uuid primary key,
  opportunity_id uuid not null,
  version_number integer not null check (version_number > 0),
  expert_profile_id uuid not null references public.expert_profiles(id) on delete restrict,
  setup_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique(opportunity_id, version_number),
  constraint paper_source_snapshot_identity check (
    jsonb_typeof(setup_snapshot) = 'object' and
    (setup_snapshot->>'opportunityVersionId') is not distinct from id::text and
    (setup_snapshot->>'opportunityId') is not distinct from opportunity_id::text and
    (setup_snapshot->>'opportunityVersionNumber') is not distinct from version_number::text and
    (setup_snapshot#>>'{source,expertProfileId}') is not distinct from expert_profile_id::text and
    setup_snapshot->>'snapshotVersion' = 'paper-setup-snapshot-v1' and
    setup_snapshot->>'executionMode' = 'paper' and octet_length(setup_snapshot::text) <= 32768
  )
);
create index paper_source_versions_expert_idx on private.paper_source_versions(expert_profile_id);

create table private.development_paper_records (
  user_id uuid not null references auth.users(id) on delete restrict,
  request_id uuid not null,
  source_version_id uuid not null references private.paper_source_versions(id) on delete restrict,
  request jsonb not null,
  revision bigint not null check (revision between 1 and 9007199254740991),
  context jsonb not null,
  journal_revision bigint not null check (journal_revision between 1 and 9007199254740991),
  created_at timestamptz not null default now(),
  primary key(user_id, request_id),
  constraint development_paper_record_binding check (
    (request->>'userId') is not distinct from user_id::text and
    (request->>'id') is not distinct from request_id::text and
    (request->>'opportunityVersionId') is not distinct from source_version_id::text and
    (context->>'userId') is not distinct from user_id::text and
    (context->>'paperFollowRequestId') is not distinct from request_id::text and
    (context->>'opportunityVersionId') is not distinct from source_version_id::text and
    request->'setupSnapshot' = context->'setupSnapshot' and
    request->>'status' in ('draft','cancelled','expired') and
    jsonb_typeof(context->'journal') = 'array' and
    octet_length(request::text) + octet_length(context::text) <= 800000
  )
);
create index development_paper_records_source_idx on private.development_paper_records(source_version_id);
create table private.development_paper_receipts (
  user_id uuid not null,
  mutation_id uuid not null,
  request_id uuid not null,
  fingerprint text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id, mutation_id),
  foreign key(user_id,request_id) references private.development_paper_records(user_id,request_id) on delete cascade
);
create index development_paper_receipts_request_idx on private.development_paper_receipts(user_id,request_id);
create table private.development_paper_audit (
  user_id uuid not null references auth.users(id) on delete restrict,
  mutation_id uuid not null,
  request_id uuid not null,
  operation text not null check (operation in ('create','cancel','expire','append_note')),
  result_revision bigint not null check (result_revision > 0),
  created_at timestamptz not null default now(),
  primary key(user_id,mutation_id)
);

alter table private.development_paper_access enable row level security;
alter table private.paper_source_versions enable row level security;
alter table private.development_paper_records enable row level security;
alter table private.development_paper_receipts enable row level security;
alter table private.development_paper_audit enable row level security;
-- No direct DML grants or client write policies. These policies are defense in depth.
create policy paper_records_owner_read on private.development_paper_records for select to authenticated using ((select auth.uid()) = user_id);
create policy paper_receipts_owner_read on private.development_paper_receipts for select to authenticated using ((select auth.uid()) = user_id);
create policy paper_audit_owner_read on private.development_paper_audit for select to authenticated using ((select auth.uid()) = user_id);
revoke all on private.development_paper_access, private.paper_source_versions,
  private.development_paper_records, private.development_paper_receipts, private.development_paper_audit from public, anon, authenticated, service_role;

create function private.paper_source_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin raise exception 'Paper source versions are immutable' using errcode='23514'; end;
$$;
create trigger paper_source_immutable before update on private.paper_source_versions for each row execute function private.paper_source_immutable();

-- Intentionally privileged, narrow RPC boundary; never a general SQL/JSON writer.
-- Clients have no table DML. All identifiers/ownership derive from verified Auth.
create function private.require_development_paper_user() returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1 from auth.users u where u.id=actor and u.is_anonymous is not true
      and u.raw_app_meta_data->>'nivedge_development'='true'
  ) then raise exception 'Development paper access denied' using errcode='42501'; end if;
  perform 1 from private.development_paper_access a where a.user_id=actor and a.expires_at > statement_timestamp() for share;
  if not found then raise exception 'Development paper access denied' using errcode='42501'; end if;
  return actor;
end; $$;

create function private.read_development_paper(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; row private.development_paper_records;
begin
  actor := private.require_development_paper_user();
  select * into row from private.development_paper_records r where r.user_id=actor and r.request_id=p_request_id;
  if not found then return jsonb_build_object('status','not_found'); end if;
  return jsonb_build_object('status','ok','trading',jsonb_build_object('request',row.request,'position',null,'revision',row.revision),
    'journal',jsonb_build_object('context',row.context,'revision',row.journal_revision));
end; $$;

create function private.mutate_development_paper(p_operation text, p_request_id uuid, p_mutation_id uuid, p_expected_revision bigint, p_details jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid; row private.development_paper_records; prior private.development_paper_receipts;
  source private.paper_source_versions; fingerprint text; result jsonb; stamp text;
  snapshot jsonb; draft jsonb; ctx jsonb; note jsonb; expiration timestamptz;
  side text; quantity numeric; price numeric; direction text;
begin
  actor := private.require_development_paper_user();
  if p_request_id is null or p_mutation_id is null or p_operation is null or
    p_operation not in ('create','cancel','expire','append_note') or p_details is null or
    jsonb_typeof(p_details) <> 'object' or octet_length(p_details::text)>65536 or
    (p_expected_revision is not null and p_expected_revision not between 1 and 9007199254740990)
  then raise exception 'Invalid paper operation' using errcode='22023'; end if;
  fingerprint := encode(sha256(convert_to(jsonb_build_object('operation',p_operation,'requestId',p_request_id,'expectedRevision',p_expected_revision,'details',p_details)::text,'UTF8')),'hex');
  -- Serialize retry identity first, then the request. Hash collisions only serialize extra work.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':mutation:' || p_mutation_id::text,0));
  select * into prior from private.development_paper_receipts r where r.user_id=actor and r.mutation_id=p_mutation_id;
  if found then
    if prior.fingerprint <> fingerprint then return jsonb_build_object('status','mutation_mismatch'); end if;
    return prior.result || jsonb_build_object('status','already_applied');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':request:' || p_request_id::text,0));
  select * into row from private.development_paper_records r where r.user_id=actor and r.request_id=p_request_id for update;
  stamp := to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  if p_operation='create' then
    if row.user_id is not null or p_expected_revision is not null then return jsonb_build_object('status','conflict','currentRevision',row.revision); end if;
    if (p_details - array['sourceVersionId','side','quantity','expiresAt','limitPrice']) <> '{}'::jsonb or
      not (p_details ?& array['sourceVersionId','side','quantity','expiresAt']) then raise exception 'Invalid create fields' using errcode='22023'; end if;
    select * into source from private.paper_source_versions s where s.id=(p_details->>'sourceVersionId')::uuid;
    if not found then return jsonb_build_object('status','source_unavailable'); end if;
    expiration := (p_details->>'expiresAt')::timestamptz;
    side := p_details->>'side'; quantity := (p_details->>'quantity')::numeric;
    if side is null or side not in ('buy','sell') or jsonb_typeof(p_details->'quantity') is distinct from 'number' or
      quantity is null or quantity <> trunc(quantity) or quantity not between 1 and 1000000 or
      expiration is null or expiration <= stamp::timestamptz or expiration > stamp::timestamptz + interval '1 day' or
      (source.setup_snapshot ? 'validUntil' and expiration > (source.setup_snapshot->>'validUntil')::timestamptz) or
      (source.setup_snapshot ? 'publishedAt' and stamp::timestamptz < (source.setup_snapshot->>'publishedAt')::timestamptz)
    then raise exception 'Invalid paper plan' using errcode='22023'; end if;
    direction := case when side='buy' then 'long' else 'short' end;
    if direction is distinct from source.setup_snapshot->>'direction' then raise exception 'Direction mismatch' using errcode='22023'; end if;
    snapshot := source.setup_snapshot || jsonb_build_object('capturedAt',stamp);
    draft := jsonb_build_object('instrument',snapshot->'instrument','side',side,'quantity',quantity,'productType','intraday','validity','day','orderType','market');
    if p_details ? 'limitPrice' then
      price := (p_details->>'limitPrice')::numeric;
      if jsonb_typeof(p_details->'limitPrice') is distinct from 'number' or price is null or price <= 0 or price > 1000000000 then raise exception 'Invalid limit price' using errcode='22023'; end if;
      draft := draft || jsonb_build_object('orderType','limit','limitPrice',price);
    end if;
    row.request := jsonb_build_object('id',p_request_id,'userId',actor,'opportunityVersionId',source.id,'status','draft','orderDraft',draft,'setupSnapshot',snapshot,'createdAt',stamp,'expiresAt',to_char(expiration at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    row.context := jsonb_build_object('userId',actor,'paperFollowRequestId',p_request_id,'opportunityVersionId',source.id,'setupSnapshot',snapshot,'journal','[]'::jsonb);
    row.revision:=1; row.journal_revision:=1;
    insert into private.development_paper_records(user_id,request_id,source_version_id,request,revision,context,journal_revision) values(actor,p_request_id,source.id,row.request,1,row.context,1);
  else
    if row.user_id is null then return jsonb_build_object('status','not_found'); end if;
    if p_expected_revision is null or p_expected_revision <> (case when p_operation='append_note' then row.journal_revision else row.revision end) then
      return jsonb_build_object('status','conflict','currentRevision',case when p_operation='append_note' then row.journal_revision else row.revision end);
    end if;
    if p_operation='append_note' then
      if (p_details - array['id','kind','note']) <> '{}'::jsonb or not (p_details ?& array['id','kind','note']) or
        jsonb_typeof(p_details->'note') is distinct from 'string' or
        char_length(btrim(p_details->>'note')) not between 1 and 4000 or
        p_details->>'kind' is null or p_details->>'kind' not in ('plan_note','management_note','review_note') or
        jsonb_typeof(p_details->'id') is distinct from 'string' or char_length(btrim(p_details->>'id')) not between 1 and 128 or
        exists(select 1 from jsonb_array_elements(row.context->'journal') e where e->>'id'=btrim(p_details->>'id'))
      then raise exception 'Invalid journal entry' using errcode='22023'; end if;
      note := jsonb_build_object('id',btrim(p_details->>'id'),'kind',p_details->>'kind','note',btrim(p_details->>'note'),'paperFollowRequestId',p_request_id,'opportunityVersionId',row.source_version_id,'createdAt',stamp);
      row.context := jsonb_set(row.context,'{journal}',(row.context->'journal') || jsonb_build_array(note));
      row.journal_revision:=row.journal_revision+1;
      update private.development_paper_records set context=row.context,journal_revision=row.journal_revision where user_id=actor and request_id=p_request_id;
    else
      if p_details <> '{}'::jsonb then raise exception 'Unexpected transition fields' using errcode='22023'; end if;
      if row.request->>'status' <> 'draft' or
        (p_operation='cancel' and stamp::timestamptz >= (row.request->>'expiresAt')::timestamptz) or
        (p_operation='expire' and stamp::timestamptz < (row.request->>'expiresAt')::timestamptz)
      then return jsonb_build_object('status','invalid_transition'); end if;
      row.request := row.request || case when p_operation='cancel' then jsonb_build_object('status','cancelled','cancelledAt',stamp) else jsonb_build_object('status','expired','expiredAt',stamp) end;
      row.revision:=row.revision+1;
      update private.development_paper_records set request=row.request,revision=row.revision where user_id=actor and request_id=p_request_id;
    end if;
  end if;
  result := jsonb_build_object('status','applied','trading',jsonb_build_object('request',row.request,'position',null,'revision',row.revision),'journal',jsonb_build_object('context',row.context,'revision',row.journal_revision));
  insert into private.development_paper_receipts(user_id,mutation_id,request_id,fingerprint,result) values(actor,p_mutation_id,p_request_id,fingerprint,result);
  insert into private.development_paper_audit(user_id,mutation_id,request_id,operation,result_revision) values(actor,p_mutation_id,p_request_id,p_operation,case when p_operation='append_note' then row.journal_revision else row.revision end);
  return result;
end; $$;

create function public.read_development_paper(p_request_id uuid) returns jsonb
language sql security invoker set search_path = '' as $$ select private.read_development_paper(p_request_id); $$;
create function public.mutate_development_paper(p_operation text,p_request_id uuid,p_mutation_id uuid,p_expected_revision bigint,p_details jsonb) returns jsonb
language sql security invoker set search_path = '' as $$ select private.mutate_development_paper(p_operation,p_request_id,p_mutation_id,p_expected_revision,p_details); $$;

revoke all on function private.paper_source_immutable(),private.require_development_paper_user(),private.read_development_paper(uuid),private.mutate_development_paper(text,uuid,uuid,bigint,jsonb),public.read_development_paper(uuid),public.mutate_development_paper(text,uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant usage on schema private to authenticated;
grant execute on function private.read_development_paper(uuid),private.mutate_development_paper(text,uuid,uuid,bigint,jsonb),public.read_development_paper(uuid),public.mutate_development_paper(text,uuid,uuid,bigint,jsonb) to authenticated;
comment on function private.mutate_development_paper(text,uuid,uuid,bigint,jsonb) is 'NIVEDGE development-only constrained atomic write boundary. Fresh DB approval/capability and auth.uid checked; fixed search_path; no arbitrary state or owner accepted.';
commit;
