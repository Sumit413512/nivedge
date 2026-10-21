-- Disposable M006 HTTP fixtures only. Dedicated Development project required.
-- Sign out every fixture session before executing. No schema/history changes.
begin;
do $$ begin
  if (select count(*) from auth.users where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003') and raw_app_meta_data->>'fixture'='nivedge-m006-http' and email in ('m006-owner@example.invalid','m006-other@example.invalid','m006-unapproved@example.invalid')) <> 3
  then raise exception 'Fixture identity mismatch; refusing cleanup'; end if;
  if exists(select 1 from public.user_consents where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003')) or
     exists(select 1 from public.organization_memberships where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003')) or
     exists(select 1 from public.organizations where created_by in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003') and id <> '60000000-0000-4000-8000-000000000004') or
     exists(select 1 from private.development_paper_records where source_version_id='60000000-0000-4000-8000-000000000006' and user_id not in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003'))
  then raise exception 'Unexpected non-fixture dependencies; refusing cleanup'; end if;
end $$;
delete from private.development_paper_audit where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_ledger where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_fills where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_quotes where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_feed_approvals where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_records where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.development_paper_access where user_id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from private.paper_source_versions where id='60000000-0000-4000-8000-000000000006' and expert_profile_id='60000000-0000-4000-8000-000000000005';
delete from public.profiles where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003');
delete from public.expert_profiles where id='60000000-0000-4000-8000-000000000005' and organization_id='60000000-0000-4000-8000-000000000004';
delete from public.organizations where id='60000000-0000-4000-8000-000000000004' and slug='m006-disposable-fixture' and created_by='60000000-0000-4000-8000-000000000001';
delete from auth.users where id in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003') and raw_app_meta_data->>'fixture'='nivedge-m006-http';
commit;
