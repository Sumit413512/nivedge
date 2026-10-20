-- Exact boolean approval, plus explicit deny policies for internal-only sources/grants.
begin;
create or replace function private.require_development_paper_user() returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1 from auth.users u where u.id=actor and u.is_anonymous is not true
      and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
  ) then raise exception 'Development paper access denied' using errcode='42501'; end if;
  perform 1 from private.development_paper_access a where a.user_id=actor and a.expires_at > statement_timestamp() for share;
  if not found then raise exception 'Development paper access denied' using errcode='42501'; end if;
  return actor;
end; $$;
create policy development_paper_access_no_client_read on private.development_paper_access for select to authenticated using (false);
create policy paper_source_versions_no_client_read on private.paper_source_versions for select to authenticated using (false);
commit;

