-- Run after the expert onboarding migration. All fixture data is rolled back.
begin;
do $test$
declare owner_id uuid := gen_random_uuid();
        reviewer_id uuid := gen_random_uuid();
        another_id uuid := gen_random_uuid();
        application uuid;
        stamp bigint := floor(extract(epoch from now()));
begin
  insert into auth.users(id) values (owner_id),(reviewer_id),(another_id);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', owner_id, 'is_anonymous', false,
    'app_metadata', jsonb_build_object('nivedge_development', true), 'aal', 'aal1')::text,true);
  set local role authenticated;
  insert into public.development_expert_applications(applicant_id, display_name, registration_type, registration_number, disclosure)
    values(owner_id,'Test applicant','research_analyst','TEST-12345','Test disclosure text') returning id into application;
  if (select count(*) from public.development_expert_applications where id = application) <> 1 then raise exception 'owner read failed'; end if;
  begin
    insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
      values(application,owner_id,'approved','Self review blocked',true);
    raise exception 'applicant should not be able to review';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',another_id,'is_anonymous',false,
      'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  if (select count(*) from public.development_expert_applications where id = application) <> 0 then raise exception 'peer sees other application'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer_id,'is_anonymous',false,
      'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
      'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',stamp-601)))::text,true);
  if (select count(*) from public.development_expert_applications where id = application) <> 1 then raise exception 'review queue unavailable'; end if;
  begin
    insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
      values(application,reviewer_id,'approved','Reviewed application',true);
    raise exception 'expired review authentication must be denied';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer_id,'is_anonymous',false,
      'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
      'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',stamp)))::text,true);
  begin
    insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
      values(application,reviewer_id,'suspended','Pre-approval suspension',false);
    raise exception 'unapproved application cannot be suspended';
  exception when check_violation then null; end;
  insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
    values(application,reviewer_id,'approved','Reviewed application',true);
  begin
    insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
      values(application,reviewer_id,'rejected','Second decision denied',false);
    raise exception 'second initial decision overwrites result';
  exception when unique_violation then null; end;
  insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
    values(application,reviewer_id,'suspended','Suspension recorded',false);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'is_anonymous',false,
      'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
  if (select count(*) from public.development_expert_decisions where application_id = application) <> 2 then raise exception 'applicant history missing'; end if;
  reset role;
end;
$test$;
rollback;
select 'expert RLS and transition rehearsal passed' as result;