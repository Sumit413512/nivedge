-- Bounded owner-scoped keyset history; no change to write permissions.
begin;
create index development_paper_records_history_idx on private.development_paper_records(user_id,created_at desc,request_id desc);

create function private.list_development_paper(p_before_created_at timestamptz,p_before_request_id uuid,p_limit integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; result jsonb;
begin
  actor := private.require_development_paper_user();
  if p_limit is null or p_limit not between 1 and 50 or
    (p_before_created_at is null) <> (p_before_request_id is null) or
    (p_before_created_at is not null and not isfinite(p_before_created_at))
  then raise exception 'Invalid history page' using errcode='22023'; end if;
  with candidates as materialized (
    select r.request_id,r.created_at,r.request,r.revision,r.journal_revision,jsonb_array_length(r.context->'journal') as note_count
    from private.development_paper_records r
    where r.user_id=actor and (p_before_created_at is null or (r.created_at,r.request_id)<(p_before_created_at,p_before_request_id))
    order by r.created_at desc,r.request_id desc limit p_limit+1
  ), visible as materialized (
    select * from candidates order by created_at desc,request_id desc limit p_limit
  )
  select jsonb_build_object('status','ok','items',coalesce((select jsonb_agg(jsonb_build_object(
    'userId',actor,'requestId',v.request_id,'status',v.request->>'status',
    'symbol',v.request#>>'{orderDraft,instrument,symbol}','market',v.request#>>'{orderDraft,instrument,market}',
    'side',v.request#>>'{orderDraft,side}','quantity',v.request#>'{orderDraft,quantity}',
    'createdAt',v.request->>'createdAt','expiresAt',v.request->>'expiresAt',
    'revision',v.revision,'journalRevision',v.journal_revision,'noteCount',v.note_count,
    'cursorCreatedAt',to_char(v.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  ) order by v.created_at desc,v.request_id desc) from visible v),'[]'::jsonb),
  'next',case when (select count(*) from candidates)>p_limit then
    (select jsonb_build_object('createdAt',to_char(v.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'requestId',v.request_id)
      from visible v order by v.created_at,v.request_id limit 1) else null end)
  into result;
  return result;
end; $$;

-- Empty timestamp means first page; a zero UUID is still a valid cursor ID
-- when a timestamp is present. Preserve microseconds in every cursor.
create function public.list_development_paper(p_before_created_at text,p_before_request_id uuid,p_limit integer) returns jsonb
language sql security invoker set search_path = '' as $$
select private.list_development_paper(
  case when p_before_created_at='' then null else p_before_created_at::timestamptz end,
  case when p_before_created_at='' then null else p_before_request_id end,p_limit);
$$;
revoke all on function private.list_development_paper(timestamptz,uuid,integer),public.list_development_paper(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function private.list_development_paper(timestamptz,uuid,integer),public.list_development_paper(text,uuid,integer) to authenticated;
commit;
