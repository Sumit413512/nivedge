-- NIVEDGE Development only. Expert applications and append-only review decisions.
begin;

create table public.development_expert_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null unique references auth.users(id) on delete restrict,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 120),
  registration_type text not null check (registration_type in ('research_analyst', 'investment_adviser')),
  registration_number text not null check (registration_number ~ '^[A-Z0-9/-]{5,40}$'),
  disclosure text not null check (char_length(btrim(disclosure)) between 10 and 2000),
  submitted_at timestamptz not null default now()
);

create table public.development_expert_decisions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.development_expert_applications(id) on delete restrict,
  reviewer_id uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected', 'suspended')),
  reason text not null check (char_length(btrim(reason)) between 10 and 1000),
  registration_checked boolean not null default false,
  decided_at timestamptz not null default now(),
  check (registration_checked = (decision = 'approved'))
);

create unique index development_expert_decision_stage_idx
  on public.development_expert_decisions (application_id, (decision = 'suspended'));
create index development_expert_decision_reviewer_idx on public.development_expert_decisions (reviewer_id);
create index development_expert_application_queue_idx on public.development_expert_applications (submitted_at desc, id desc);

alter table public.development_expert_applications enable row level security;
alter table public.development_expert_decisions enable row level security;
revoke all on public.development_expert_applications, public.development_expert_decisions from public, anon, authenticated;
grant select on public.development_expert_applications, public.development_expert_decisions to authenticated;
grant insert (applicant_id, display_name, registration_type, registration_number, disclosure)
  on public.development_expert_applications to authenticated;
grant insert (application_id, reviewer_id, decision, reason, registration_checked)
  on public.development_expert_decisions to authenticated;

create policy development_expert_application_read on public.development_expert_applications for select to authenticated
using (((select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb and
   (select auth.jwt()) ->> 'is_anonymous' = 'false') and (applicant_id = (select auth.uid()) or ((select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true,"nivedge_expert_reviewer":true}'::jsonb and
   (select auth.jwt()) ->> 'is_anonymous' = 'false' and (select auth.jwt()) ->> 'aal' = 'aal2')));
create policy development_expert_application_submit on public.development_expert_applications for insert to authenticated
with check (((select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb and
   (select auth.jwt()) ->> 'is_anonymous' = 'false') and applicant_id = (select auth.uid()));

create policy development_expert_decision_read on public.development_expert_decisions for select to authenticated
using (exists (select 1 from public.development_expert_applications application where application.id = application_id));

create policy development_expert_decision_record on public.development_expert_decisions for insert to authenticated
with check (
  ((select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true,"nivedge_expert_reviewer":true}'::jsonb and
   (select auth.jwt()) ->> 'is_anonymous' = 'false' and (select auth.jwt()) ->> 'aal' = 'aal2') and reviewer_id = (select auth.uid())
  and jsonb_path_exists(
    (select auth.jwt()) -> 'amr',
    '$[0] ? (@.method == "totp" && @.timestamp >= $min && @.timestamp <= $max)',
    jsonb_build_object('min', floor(extract(epoch from now())) - 600, 'max', floor(extract(epoch from now())) + 30)
  )
  and exists (
    select 1 from public.development_expert_applications application
    where application.id = application_id and application.applicant_id <> (select auth.uid())
  )
);

create function private.check_development_expert_suspension()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.development_expert_decisions
    where application_id = new.application_id and decision = 'approved') then
    raise exception 'Only an approved application can be suspended' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_development_expert_suspension() from public, anon, authenticated;
create trigger development_expert_suspension_needs_approval
  before insert on public.development_expert_decisions
  for each row when (new.decision = 'suspended')
  execute function private.check_development_expert_suspension();

commit;
