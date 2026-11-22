-- Run after the publication migration. All fixture data is rolled back.
begin;
do $test$
declare author uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  reader uuid := gen_random_uuid();
  expert uuid;
  draft uuid;
  ts bigint := floor(extract(epoch from now()));
begin
  insert into auth.users(id) values (author),(reviewer),(reader);
  insert into public.development_expert_applications(applicant_id,display_name,registration_type,registration_number,disclosure)
  values (author,'Rehearsal author','research_analyst','TEST-12345','Disposable disclosure') returning id into expert;
  insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
  values (expert,reviewer,'approved','Verified disposable registration',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',author,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  set local role authenticated;
  insert into public.development_opportunity_drafts(author_id,expert_application_id,title,symbol,thesis,risks)
  values(author,expert,'Initial rehearsal title','TEST','Disposable opportunity thesis','Disposable opportunity risks')
  returning id into draft;
  update public.development_opportunity_drafts set title='Edited rehearsal title',state='submitted' where id=draft;
  begin
    update public.development_opportunity_drafts set title='Must stay immutable' where id=draft;
    raise exception 'author edited submitted content';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  if exists(select 1 from public.development_opportunity_drafts where id=draft) or
    exists(select 1 from public.development_opportunity_publications where id=draft) then
    raise exception 'reader saw unpublished content';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
    'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ts-601)))::text,true);
  begin
    update public.development_opportunity_drafts set state='published',review_reason='Approved disposable thesis' where id=draft;
    raise exception 'stale MFA could publish';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
    'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ts)))::text,true);
  begin
    update public.development_opportunity_drafts set state='published',review_reason='Approved disposable thesis',title='Reviewer edited title' where id=draft;
    raise exception 'reviewer could change content';
  exception when insufficient_privilege then null; end;
  update public.development_opportunity_drafts set state='published',review_reason='Approved disposable thesis' where id=draft;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  if not exists(select 1 from public.development_opportunity_publications where id=draft and title='Edited rehearsal title')
    or exists(select 1 from public.development_opportunity_drafts where id=draft) then raise exception 'private feed policy failed'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
    'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ts)))::text,true);
  update public.development_opportunity_drafts set state='withdrawn',withdrawal_reason='Withdraw disposable publication' where id=draft;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,
    'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  if exists(select 1 from public.development_opportunity_publications where id=draft) then raise exception 'withdrawn item remained readable'; end if;
  reset role;
  if not exists(select 1 from public.development_opportunity_publications where id=draft and withdrawn_at is not null
    and title='Edited rehearsal title') then raise exception 'snapshot not retained'; end if;
end;
$test$;
rollback;
select 'opportunity publication rehearsal passed' as result;