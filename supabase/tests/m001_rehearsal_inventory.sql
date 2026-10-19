select jsonb_build_object(
'tables',(select jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity) order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),
'policies',(select jsonb_agg(to_jsonb(p) order by tablename,policyname) from pg_policies p where schemaname='public'),
'table_grants',(select jsonb_agg(jsonb_build_object('table',table_name,'role',grantee,'privilege',privilege_type) order by table_name,grantee,privilege_type) from information_schema.table_privileges where table_schema='public' and grantee in ('anon','authenticated','service_role','PUBLIC')),
'column_grants',(select jsonb_agg(jsonb_build_object('table',table_name,'column',column_name,'privilege',privilege_type) order by table_name,column_name,privilege_type) from information_schema.column_privileges where table_schema='public' and grantee='authenticated' and privilege_type in ('INSERT','UPDATE')),
'indexes',(select jsonb_agg(jsonb_build_object('table',tablename,'name',indexname,'definition',indexdef) order by indexname) from pg_indexes where schemaname='public'),
'triggers',(select jsonb_agg(jsonb_build_object('table',c.relname,'name',t.tgname) order by t.tgname) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal),
'private_function',(select jsonb_build_object('security_definer',p.prosecdef,'config',p.proconfig,'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='set_updated_at'),
'auth_users',(select count(*) from auth.users),
'product_rows',(select count(*) from public.profiles)+(select count(*) from public.organizations)+(select count(*) from public.organization_memberships)+(select count(*) from public.expert_profiles)+(select count(*) from public.regulatory_registrations)+(select count(*) from public.terms_versions)+(select count(*) from public.user_consents)
) as inventory;

