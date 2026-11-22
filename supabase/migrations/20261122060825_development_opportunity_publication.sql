-- NIVEDGE Development only: private opportunity drafts and immutable publication snapshots.
begin;

create table public.development_opportunity_drafts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  expert_application_id uuid not null references public.development_expert_applications(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9._-]{0,23}$'),
  thesis text not null check (char_length(btrim(thesis)) between 15 and 3000),
  risks text not null check (char_length(btrim(risks)) between 15 and 2000),
  revision integer not null default 1 check (revision > 0),
  state text not null default 'draft' check (state in ('draft','submitted','published','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  review_reason text check (char_length(btrim(review_reason)) between 10 and 1000),
  reviewer_id uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  withdrawal_reason text check (char_length(btrim(withdrawal_reason)) between 10 and 1000),
  withdrawn_by uuid references auth.users(id) on delete restrict,
  withdrawn_at timestamptz
);
create index development_opportunity_author_idx on public.development_opportunity_drafts(author_id, created_at desc, id desc);
create index development_opportunity_queue_idx on public.development_opportunity_drafts(state, submitted_at desc, id desc);
create index development_opportunity_expert_idx on public.development_opportunity_drafts(expert_application_id);
create index development_opportunity_reviewer_idx on public.development_opportunity_drafts(reviewer_id);
create index development_opportunity_withdrawer_idx on public.development_opportunity_drafts(withdrawn_by);

create table public.development_opportunity_publications (
  id uuid primary key references public.development_opportunity_drafts(id) on delete restrict,
  expert_application_id uuid not null references public.development_expert_applications(id) on delete restrict,
  author_name text not null,
  title text not null,
  symbol text not null,
  thesis text not null,
  risks text not null,
  published_at timestamptz not null,
  withdrawn_at timestamptz
);
create index development_opportunity_publications_expert_idx on public.development_opportunity_publications(expert_application_id);
create index development_opportunity_feed_idx on public.development_opportunity_publications(published_at desc,id desc) where withdrawn_at is null;

create function private.dev_opportunity_expert_active(application uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.development_expert_decisions d
    where d.application_id = application and d.decision = 'approved'
  ) and not exists (
    select 1 from public.development_expert_decisions d
    where d.application_id = application and d.decision = 'suspended'
  );
$$;
revoke all on function private.dev_opportunity_expert_active(uuid) from public, anon, authenticated;
grant execute on function private.dev_opportunity_expert_active(uuid) to authenticated;

alter table public.development_opportunity_drafts enable row level security;
alter table public.development_opportunity_publications enable row level security;
revoke all on public.development_opportunity_drafts, public.development_opportunity_publications from public, anon, authenticated;
grant select on public.development_opportunity_drafts, public.development_opportunity_publications to authenticated;
grant insert (author_id, expert_application_id, title, symbol, thesis, risks) on public.development_opportunity_drafts to authenticated;
grant update (title, symbol, thesis, risks, state, review_reason, withdrawal_reason) on public.development_opportunity_drafts to authenticated;

create policy development_opportunity_draft_read on public.development_opportunity_drafts for select to authenticated
using (
  (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb
  and (select auth.jwt()) ->> 'is_anonymous' = 'false'
  and (author_id = (select auth.uid()) or (
    state <> 'draft'
    and (select auth.jwt()) ->> 'aal' = 'aal2'
    and (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_expert_reviewer":true}'::jsonb
  ))
);

create policy development_opportunity_draft_insert on public.development_opportunity_drafts for insert to authenticated
with check (
  (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb
  and (select auth.jwt()) ->> 'is_anonymous' = 'false'
  and author_id = (select auth.uid())
  and exists (select 1 from public.development_expert_applications a where a.id = expert_application_id and a.applicant_id = (select auth.uid()))
  and private.dev_opportunity_expert_active(expert_application_id)
);

-- The trigger enforces actor, allowed transitions, unchanged reviewed content and server timestamps.
create policy development_opportunity_draft_update on public.development_opportunity_drafts for update to authenticated
using (
  (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb
  and (select auth.jwt()) ->> 'is_anonymous' = 'false'
  and (author_id = (select auth.uid()) or (
    state <> 'draft'
    and (select auth.jwt()) ->> 'aal' = 'aal2'
    and (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_expert_reviewer":true}'::jsonb
  ))
)
with check (
  (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb
  and (select auth.jwt()) ->> 'is_anonymous' = 'false'
  and (author_id = (select auth.uid()) or (
    state <> 'draft'
    and (select auth.jwt()) ->> 'aal' = 'aal2'
    and (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_expert_reviewer":true}'::jsonb
  ))
);

create policy development_opportunity_publication_read on public.development_opportunity_publications for select to authenticated
using (
  (select auth.jwt()) -> 'app_metadata' @> '{"nivedge_development":true}'::jsonb
  and (select auth.jwt()) ->> 'is_anonymous' = 'false'
  and withdrawn_at is null
  and private.dev_opportunity_expert_active(expert_application_id)
);

create function private.dev_opportunity_guard_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  claims jsonb := auth.jwt();
begin
  new.revision := old.revision + 1;
  if actor = old.author_id then
    if old.state <> 'draft' or new.state not in ('draft','submitted')
      or new.review_reason is not null or new.withdrawal_reason is not null
      or not private.dev_opportunity_expert_active(old.expert_application_id) then
      raise exception 'Draft cannot be changed' using errcode = '42501';
    end if;
    if new.state = 'submitted' then new.submitted_at := now(); end if;
    return new;
  end if;

  if actor is null or claims ->> 'aal' is distinct from 'aal2'
    or not coalesce(claims -> 'app_metadata' @> '{"nivedge_expert_reviewer":true}'::jsonb, false)
    or not coalesce(jsonb_path_exists(
      claims -> 'amr', '$[0] ? (@.method == "totp" && @.timestamp >= $min && @.timestamp <= $max)',
      jsonb_build_object('min',floor(extract(epoch from now())) - 600,'max',floor(extract(epoch from now())) + 30)
    ), false)
    or row(new.title,new.symbol,new.thesis,new.risks) is distinct from row(old.title,old.symbol,old.thesis,old.risks) then
    raise exception 'Opportunity review denied' using errcode = '42501';
  end if;

  if old.state = 'submitted' and new.state in ('published','rejected')
    and new.review_reason is not null and new.withdrawal_reason is null then
    if new.state = 'published' and not private.dev_opportunity_expert_active(old.expert_application_id) then
      raise exception 'Expert approval is no longer active' using errcode = '42501';
    end if;
    new.reviewer_id := actor;
    new.reviewed_at := now();
    return new;
  end if;

  if old.state = 'published' and new.state = 'withdrawn'
    and new.withdrawal_reason is not null and new.review_reason is not distinct from old.review_reason then
    new.withdrawn_by := actor;
    new.withdrawn_at := now();
    return new;
  end if;
  raise exception 'Opportunity transition denied' using errcode = '42501';
end;
$$;
revoke all on function private.dev_opportunity_guard_update() from public, anon, authenticated;
create trigger development_opportunity_guard_update before update on public.development_opportunity_drafts
for each row execute function private.dev_opportunity_guard_update();

-- The projection is written only by this trigger. Reviewer identities and reasons are never copied.
create function private.dev_opportunity_publish_snapshot()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() = old.author_id then
    raise exception 'Publication actor denied' using errcode = '42501';
  end if;
  if old.state = 'submitted' and new.state = 'published' then
    insert into public.development_opportunity_publications
      (id,expert_application_id,author_name,title,symbol,thesis,risks,published_at)
      select new.id,new.expert_application_id,a.display_name,new.title,new.symbol,new.thesis,new.risks,new.reviewed_at
      from public.development_expert_applications a where a.id = new.expert_application_id;
  elsif old.state = 'published' and new.state = 'withdrawn' then
    update public.development_opportunity_publications set withdrawn_at = new.withdrawn_at where id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function private.dev_opportunity_publish_snapshot() from public, anon, authenticated;
create trigger development_opportunity_publish_snapshot after update on public.development_opportunity_drafts
for each row when (old.state is distinct from new.state and new.state in ('published','withdrawn'))
execute function private.dev_opportunity_publish_snapshot();

commit;
