begin;
do $cleanup$ declare t text; n bigint; begin
if (select count(*) from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind in ('r','p','v','m','f','S')) <> 7 then raise exception 'Unexpected public inventory: refuse cleanup'; end if;
foreach t in array array['profiles','organizations','organization_memberships','expert_profiles','regulatory_registrations','terms_versions','user_consents'] loop execute format('select count(*) from public.%I',t) into n; if n<>0 then raise exception 'Nonempty rehearsal table %: refuse cleanup',t; end if; end loop;
if exists(select 1 from auth.users) then raise exception 'Auth fixture rollback failed: refuse cleanup'; end if;
end; $cleanup$;
drop policy organizations_select_member on public.organizations;
drop table public.user_consents;
drop table public.regulatory_registrations;
drop table public.expert_profiles;
drop table public.organization_memberships;
drop table public.organizations;
drop table public.profiles;
drop table public.terms_versions;
drop function private.set_updated_at();
drop schema private;
commit;

