-- Run after the publication-to-paper migration. Fixture data is rolled back.
begin;
do $test$
declare author uuid := gen_random_uuid();
 reviewer uuid := gen_random_uuid(); reader uuid := gen_random_uuid();
 expert uuid; publication uuid; req uuid := gen_random_uuid(); mid uuid := gen_random_uuid();
 details jsonb; result jsonb; ts bigint := floor(extract(epoch from now()));
begin
 insert into auth.users(id,raw_app_meta_data) values(author,'{"nivedge_development":true}'),(reviewer,'{"nivedge_development":true,"nivedge_expert_reviewer":true}'),(reader,'{"nivedge_development":true}');
 insert into public.development_expert_applications(applicant_id,display_name,registration_type,registration_number,disclosure)
 values(author,'Test author','research_analyst','TEST-188','Disposable author disclosure') returning id into expert;
 insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked)
 values(expert,reviewer,'approved','Disposable expert approval',true);
 insert into private.development_paper_access(user_id,expires_at) values(reader,now()+interval '1 hour');
 insert into public.development_opportunity_drafts(author_id,expert_application_id,title,symbol,thesis,risks,paper_market,paper_direction)
 values(author,expert,'Test reviewed paper setup','TEST-BRIDGE','Disposable publication thesis','Disposable publication risks','NSE','long') returning id into publication;
 details:=jsonb_build_object('sourceVersionId',publication,'side','buy','quantity',25,'expiresAt',now()+interval '30 minutes');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
 set local role authenticated;
 if public.mutate_development_paper('create',req,mid,0,details)->>'status' <> 'source_unavailable' then raise exception 'draft is followable'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',author,'is_anonymous',false,'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
 update public.development_opportunity_drafts set state='submitted' where id=publication;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'is_anonymous',false,
 'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
 'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ts)))::text,true);
 begin
  update public.development_opportunity_drafts set state='published',review_reason='Disposable approval reason',paper_direction='short' where id=publication;
  raise exception 'reviewer edited direction';
 exception when insufficient_privilege then null; end;
 update public.development_opportunity_drafts set state='published',review_reason='Disposable approval reason' where id=publication;
 begin
  perform public.mutate_development_paper('create',req,mid,0,details);
  raise exception 'reviewer lacks paper grant';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
 result:=public.mutate_development_paper('create',req,mid,0,details);
 if result->>'status'<>'applied' or result#>>'{trading,request,setupSnapshot,source,developmentExpertApplicationId}' is distinct from expert::text
  or result#>>'{trading,request,setupSnapshot,instrument,instrumentId}' is distinct from 'NSE:TEST-BRIDGE'
  or result#>>'{trading,request,orderDraft,side}' is distinct from 'buy' then raise exception 'reviewed snapshot did not create plan'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reviewer,'is_anonymous',false,
 'app_metadata',jsonb_build_object('nivedge_development',true,'nivedge_expert_reviewer',true),'aal','aal2',
 'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',ts)))::text,true);
 update public.development_opportunity_drafts set state='withdrawn',withdrawal_reason='Disposable withdrawal reason' where id=publication;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',reader,'is_anonymous',false,'app_metadata',jsonb_build_object('nivedge_development',true),'aal','aal1')::text,true);
 if public.mutate_development_paper('create',gen_random_uuid(),gen_random_uuid(),0,details)->>'status'<>'source_unavailable' then raise exception 'withdrawn source accepted new plan'; end if;
 if public.mutate_development_paper('create',req,mid,0,details)->>'status'<>'already_applied' then raise exception 'retry after withdrawal lost its receipt'; end if;
 if public.read_development_paper(req)->>'status'<>'ok' then raise exception 'saved plan history disappeared'; end if;
 reset role;
end;
$test$;
rollback;
select 'publication to paper rehearsal passed' as result;