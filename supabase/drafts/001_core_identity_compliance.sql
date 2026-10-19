-- NIVEDGE DRAFT SQL — NOT AN EXECUTABLE MIGRATION
-- Gate 3 review revision: least-privilege identity / organisation / expert compliance / legal-consent tranche.
-- Do not move to supabase/migrations or apply persistently until migration promotion prerequisites pass.

begin;

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (display_name is null or char_length(display_name) between 1 and 120)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  legal_name text not null,
  slug text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_kind_check check (kind in ('research_entity', 'platform_internal', 'other')),
  constraint organizations_legal_name_length check (char_length(legal_name) between 2 and 200),
  constraint organizations_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 80)
);

create table public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id),
  constraint organization_memberships_role_check check (role in ('member', 'expert_admin', 'compliance_reviewer'))
);

create table public.expert_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete restrict,
  public_name text not null,
  bio text,
  publication_status text not null default 'disabled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expert_profiles_public_name_length check (char_length(public_name) between 2 and 120),
  constraint expert_profiles_bio_length check (bio is null or char_length(bio) <= 4000),
  constraint expert_profiles_publication_status_check check (publication_status in ('disabled', 'review_required', 'enabled', 'suspended'))
);

create table public.regulatory_registrations (
  id uuid primary key default gen_random_uuid(),
  expert_profile_id uuid not null references public.expert_profiles(id) on delete cascade,
  registration_type text not null,
  registration_number text not null,
  registered_legal_name text not null,
  status text not null default 'pending_verification',
  valid_from date,
  valid_until date,
  last_verified_at timestamptz,
  source_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (registration_type, registration_number),
  constraint regulatory_registration_type_check check (registration_type in ('research_analyst', 'research_entity', 'investment_adviser', 'other_permitted')),
  constraint regulatory_registration_status_check check (status in ('pending_verification', 'active', 'expiring', 'expired', 'suspended', 'rejected')),
  constraint regulatory_registration_number_length check (char_length(registration_number) between 3 and 80),
  constraint regulatory_legal_name_length check (char_length(registered_legal_name) between 2 and 200),
  constraint regulatory_validity_check check (valid_until is null or valid_from is null or valid_until >= valid_from)
);

create table public.terms_versions (
  id uuid primary key default gen_random_uuid(),
  document_type text not null,
  version text not null,
  status text not null default 'draft',
  content_sha256 text not null,
  effective_at timestamptz,
  created_at timestamptz not null default now(),
  unique (document_type, version),
  constraint terms_document_type_check check (document_type in ('terms_of_use', 'privacy_notice', 'research_terms', 'mitc', 'risk_disclosure', 'broker_execution_consent')),
  constraint terms_status_check check (status in ('draft', 'active', 'retired')),
  constraint terms_hash_check check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint active_terms_have_effective_time check (status <> 'active' or effective_at is not null)
);

create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  terms_version_id uuid not null references public.terms_versions(id) on delete restrict,
  accepted_at timestamptz not null default now(),
  accepted_via text not null default 'web',
  unique (user_id, terms_version_id),
  constraint user_consents_channel_check check (accepted_via in ('web'))
);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger organizations_set_updated_at before update on public.organizations for each row execute function private.set_updated_at();
create trigger expert_profiles_set_updated_at before update on public.expert_profiles for each row execute function private.set_updated_at();
create trigger regulatory_registrations_set_updated_at before update on public.regulatory_registrations for each row execute function private.set_updated_at();

revoke all on function private.set_updated_at() from public;
revoke all on function private.set_updated_at() from anon, authenticated;

create index organization_memberships_user_id_idx on public.organization_memberships(user_id);
create index organizations_created_by_idx on public.organizations(created_by);
-- organization_id already has a unique index; consent user_id is the leading unique-key column.
create index regulatory_registrations_expert_profile_id_idx on public.regulatory_registrations(expert_profile_id);
create index user_consents_terms_version_id_idx on public.user_consents(terms_version_id);

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.expert_profiles enable row level security;
alter table public.regulatory_registrations enable row level security;
alter table public.terms_versions enable row level security;
alter table public.user_consents enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.organizations from anon, authenticated;
revoke all on public.organization_memberships from anon, authenticated;
revoke all on public.expert_profiles from anon, authenticated;
revoke all on public.regulatory_registrations from anon, authenticated;
revoke all on public.terms_versions from anon, authenticated;
revoke all on public.user_consents from anon, authenticated;

grant select on public.profiles to authenticated;
grant insert (id, display_name) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.organizations to authenticated;
grant select on public.organization_memberships to authenticated;
grant select on public.expert_profiles to authenticated;
grant select on public.regulatory_registrations to authenticated;
grant select on public.terms_versions to anon, authenticated;
grant select on public.user_consents to authenticated;
grant insert (user_id, terms_version_id, accepted_via) on public.user_consents to authenticated;

-- Supabase default privileges may already grant ALL to service_role; replace them explicitly.
revoke all on public.profiles, public.organizations, public.organization_memberships,
  public.expert_profiles, public.regulatory_registrations, public.terms_versions,
  public.user_consents from service_role;
grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.organizations to service_role;
grant select, insert, update, delete on public.organization_memberships to service_role;
grant select, insert, update, delete on public.expert_profiles to service_role;
grant select, insert, update, delete on public.regulatory_registrations to service_role;
grant select, insert, update, delete on public.terms_versions to service_role;
grant select, insert, update, delete on public.user_consents to service_role;

create policy profiles_select_own on public.profiles for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = id);
create policy profiles_insert_own on public.profiles for insert to authenticated
with check ((select auth.uid()) is not null and (select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = id)
with check ((select auth.uid()) is not null and (select auth.uid()) = id);

create policy memberships_select_own on public.organization_memberships for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy organizations_select_member on public.organizations for select to authenticated
using ((select auth.uid()) is not null and exists (
  select 1 from public.organization_memberships membership
  where membership.organization_id = organizations.id and membership.user_id = (select auth.uid())
));

create policy expert_profiles_select_member on public.expert_profiles for select to authenticated
using ((select auth.uid()) is not null and exists (
  select 1 from public.organization_memberships membership
  where membership.organization_id = expert_profiles.organization_id and membership.user_id = (select auth.uid())
));

create policy regulatory_registrations_select_member on public.regulatory_registrations for select to authenticated
using ((select auth.uid()) is not null and exists (
  select 1 from public.expert_profiles expert
  join public.organization_memberships membership on membership.organization_id = expert.organization_id
  where expert.id = regulatory_registrations.expert_profile_id and membership.user_id = (select auth.uid())
));

create policy terms_versions_select_active on public.terms_versions for select to anon, authenticated
using (status = 'active' and effective_at is not null and effective_at <= now());

create policy user_consents_select_own on public.user_consents for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy user_consents_insert_own_active on public.user_consents for insert to authenticated
with check (
  (select auth.uid()) is not null
  and (select auth.uid()) = user_id
  and exists (
    select 1 from public.terms_versions terms
    where terms.id = terms_version_id
      and terms.status = 'active'
      and terms.effective_at is not null
      and terms.effective_at <= now()
  )
);

comment on table public.regulatory_registrations is 'Internal regulatory registration source; do not expose as the public expert directory without a separately reviewed projection.';
comment on table public.user_consents is 'Append-only owner consent evidence for active versioned legal documents; no normal update/delete privilege.';

commit;
