import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {spawnSync} from "node:child_process";
import {createClient} from "@supabase/supabase-js";

const api="http://127.0.0.1:55431";
const db=new URL(process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL??"");
assert.equal(db.protocol,"postgresql:");
assert.equal(db.hostname,"127.0.0.1");
assert.equal(db.port,"55432");
assert.equal(db.pathname,"/postgres");
assert.equal(db.search,"");assert.equal(db.hash,"");
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,api);
assert.equal(process.env.NEXT_PUBLIC_APP_ENV,"nivedge-product-rehearsal");
assert.equal(process.env.NEXT_PUBLIC_SITE_URL,"http://127.0.0.1:3100");
assert.ok(process.env.NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY);
const admin=createClient(api,process.env.NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const password=randomBytes(24).toString("hex");
const uuid=/^[a-f0-9-]{36}$/;
const id=value=>{assert.match(value,uuid);return "'"+value+"'::uuid";};
export function sql(statement) {
  const result=spawnSync("psql",["-X","-v","ON_ERROR_STOP=1","-qAt"],{
    input:statement,encoding:"utf8",timeout:20000,
    env:{PATH:process.env.PATH,PGHOST:db.hostname,PGPORT:db.port,PGDATABASE:"postgres",
      PGUSER:decodeURIComponent(db.username),PGPASSWORD:decodeURIComponent(db.password)}
  });
  if(result.error)throw result.error;
  assert.equal(result.status,0,"Local SQL fixture failed: "+result.stderr);
  return result.stdout.trim();
}
export async function createFixtures() {
  const users={};
  for(const role of ["authorA","authorB","reviewer","reader","peer","outsider"]){
    const email=role.toLowerCase()+"-"+randomUUID()+"@example.test";
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,
      app_metadata:role==="outsider"?{}:{nivedge_development:true,...(role==="reviewer"?{nivedge_expert_reviewer:true}:{})}});
    assert.ok(!error&&data.user,"Local fixture Auth creation failed: "+role);
    assert.equal(data.user.app_metadata?.nivedge_development===true,role!=="outsider","Fixture approval metadata mismatch");
    users[role]={id:data.user.id,email,password};
  }
  // Verify the password provider and signed metadata through the actual local public Auth API.
  const publicClient=createClient(api,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const probe=await publicClient.auth.signInWithPassword({email:users.reader.email,password});
  assert.ok(!probe.error&&probe.data.session&&probe.data.user?.app_metadata?.nivedge_development===true,
    "Local password Auth preflight failed: "+(probe.error?.code??"missing approved session"));
  await publicClient.auth.signOut({scope:"local"});
  console.log("Local password Auth preflight passed.");
  const a=randomUUID(),b=randomUUID(),p=randomUUID(),q=randomUUID(),hidden=randomUUID();
  sql(`begin;
  insert into public.development_expert_applications(id,applicant_id,display_name,registration_type,registration_number,disclosure) values
  (${id(a)},${id(users.authorA.id)},'Fixture Alpha','research_analyst','TEST-LOCAL-A','Disposable isolated reviewer fixture'),
  (${id(b)},${id(users.authorB.id)},'Fixture Beta','research_analyst','TEST-LOCAL-B','Disposable isolated reviewer fixture');
  insert into public.development_expert_decisions(application_id,reviewer_id,decision,reason,registration_checked) values
  (${id(a)},${id(users.reviewer.id)},'approved','Disposable test approval',true),
  (${id(b)},${id(users.reviewer.id)},'approved','Disposable test approval',true);
  insert into private.development_paper_access(user_id,expires_at) values
  (${id(users.reader.id)},now()+interval '1 hour'),(${id(users.peer.id)},now()+interval '1 hour');
  insert into public.development_opportunity_drafts(id,author_id,expert_application_id,title,symbol,thesis,risks,paper_market,paper_direction) values
  (${id(p)},${id(users.authorA.id)},${id(a)},'Fixture reviewed long','TEST-ALPHA','Disposable long thesis','Disposable long risk','NSE','long'),
  (${id(q)},${id(users.authorB.id)},${id(b)},'Fixture reviewed short','TEST-BETA','Disposable short thesis','Disposable short risk','BSE','short'),
  (${id(hidden)},${id(users.authorA.id)},${id(a)},'Fixture hidden draft','TEST-HIDDEN','Disposable hidden thesis','Disposable hidden risk','NSE','long');
  select set_config('request.jwt.claims',jsonb_build_object('sub',${id(users.authorA.id)},'is_anonymous',false,'app_metadata','{"nivedge_development":true}'::jsonb,'aal','aal1')::text,true);
  set local role authenticated;
  update public.development_opportunity_drafts set state='submitted' where id=${id(p)};
  select set_config('request.jwt.claims',jsonb_build_object('sub',${id(users.authorB.id)},'is_anonymous',false,'app_metadata','{"nivedge_development":true}'::jsonb,'aal','aal1')::text,true);
  update public.development_opportunity_drafts set state='submitted' where id=${id(q)};
  select set_config('request.jwt.claims',jsonb_build_object('sub',${id(users.reviewer.id)},'is_anonymous',false,'app_metadata','{"nivedge_development":true,"nivedge_expert_reviewer":true}'::jsonb,'aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',floor(extract(epoch from now())))))::text,true);
  update public.development_opportunity_drafts set state='published',review_reason='Disposable reviewed publication' where id in(${id(p)},${id(q)});
  reset role;
  commit;`);
  return {users,authorIds:[a,b],publicationIds:[p,q],hidden};
}
export function withdrawFixture(fixtures) {
  sql(`begin;
  select set_config('request.jwt.claims',jsonb_build_object('sub',${id(fixtures.users.reviewer.id)},'is_anonymous',false,'app_metadata','{"nivedge_development":true,"nivedge_expert_reviewer":true}'::jsonb,'aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',floor(extract(epoch from now())))))::text,true);
  set local role authenticated;
  update public.development_opportunity_drafts set state='withdrawn',withdrawal_reason='Disposable withdrawal fixture' where id=${id(fixtures.publicationIds[0])};
  reset role;
  commit;`);
}
export function revokePaper(fixtures) {
  sql("delete from private.development_paper_access where user_id="+id(fixtures.users.reader.id)+";");
}
