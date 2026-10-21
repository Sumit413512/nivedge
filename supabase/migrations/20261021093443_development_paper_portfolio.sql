-- Complete owner snapshot, bounded before transfer; never return partial totals.
begin;
create function private.read_development_paper_portfolio() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; result jsonb;
begin
  actor := private.require_development_paper_user();
  with candidates as materialized (
    select r.request_id,r.created_at,r.request,r.position,r.revision
    from private.development_paper_records r where r.user_id=actor
    order by r.created_at desc,r.request_id desc limit 201
  )
  select case when count(*) > 200 or coalesce(sum(octet_length(request::text)+octet_length(coalesce(position,'null'::jsonb)::text)),0)>2097152
    then jsonb_build_object('status','capacity_exceeded')
    else jsonb_build_object('status','ok','evaluatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'items',coalesce(jsonb_agg(jsonb_build_object('request',request,'position',position,'revision',revision)
        order by created_at desc,request_id desc),'[]'::jsonb)) end into result from candidates;
  return result;
end; $$;
create function public.read_development_paper_portfolio() returns jsonb
language sql security invoker set search_path = '' as $$ select private.read_development_paper_portfolio(); $$;
revoke all on function private.read_development_paper_portfolio(),public.read_development_paper_portfolio() from public,anon,authenticated,service_role;
grant execute on function private.read_development_paper_portfolio(),public.read_development_paper_portfolio() to authenticated;
commit;
