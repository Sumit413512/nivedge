-- Forward-only development input hardening; original migration history preserved.
begin;
create function private.paper_trim(value text) returns text language sql immutable security invoker set search_path = '' as $trim$
select btrim(value, E' \t\n\r\f\v' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
$trim$;
revoke all on function private.paper_trim(text) from public,anon,authenticated,service_role;
create or replace function private.mutate_development_paper(p_operation text, p_request_id uuid, p_mutation_id uuid, p_expected_revision bigint, p_details jsonb) returns jsonb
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
      expiration is null or expiration < stamp::timestamptz + interval '1 second' or expiration > stamp::timestamptz + interval '1 day' or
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
        char_length(private.paper_trim(p_details->>'note')) not between 1 and 4000 or octet_length(private.paper_trim(p_details->>'note')) > 4000 or
        p_details->>'kind' is null or p_details->>'kind' not in ('plan_note','management_note','review_note') or
        jsonb_typeof(p_details->'id') is distinct from 'string' or char_length(private.paper_trim(p_details->>'id')) not between 1 and 128 or private.paper_trim(p_details->>'id') !~ '^[A-Za-z0-9_-]{1,128}$' or
        exists(select 1 from jsonb_array_elements(row.context->'journal') e where e->>'id'=private.paper_trim(p_details->>'id'))
      then raise exception 'Invalid journal entry' using errcode='22023'; end if;
      note := jsonb_build_object('id',private.paper_trim(p_details->>'id'),'kind',p_details->>'kind','note',private.paper_trim(p_details->>'note'),'paperFollowRequestId',p_request_id,'opportunityVersionId',row.source_version_id,'createdAt',stamp);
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

create or replace function public.mutate_development_paper(p_operation text,p_request_id uuid,p_mutation_id uuid,p_expected_revision bigint,p_details jsonb) returns jsonb
language sql security invoker set search_path = '' as $wrapper$
select private.mutate_development_paper(p_operation,p_request_id,p_mutation_id,case when p_operation='create' and p_expected_revision=0 then null else p_expected_revision end,p_details);
$wrapper$;
alter table private.paper_source_versions add constraint paper_source_required_fields check (
setup_snapshot ?& array['snapshotVersion','opportunityId','opportunityVersionId','opportunityVersionNumber','instrument','direction','executionMode','source','capturedAt'] and
jsonb_typeof(setup_snapshot->'instrument') is not distinct from 'object' and
jsonb_typeof(setup_snapshot->'source') is not distinct from 'object' and
setup_snapshot->>'direction' in ('long','short') and
setup_snapshot->>'snapshotVersion' is not distinct from 'paper-setup-snapshot-v1' and
setup_snapshot->>'executionMode' is not distinct from 'paper');
commit;
