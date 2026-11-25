// Disposable local database only; no hosted backup or real broker execution.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {spawn,spawnSync} from "node:child_process";
import {sql} from "./fixtures.mjs";

export async function runPostgresFixtureExecution({create,confirmed,permits,consumedAt,dispatchAt}){
 const url=new URL(process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL??"");
 assert.equal(url.protocol,"postgresql:");assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"55432");
 assert.equal(url.pathname,"/postgres");assert.equal(url.search,"");assert.equal(url.hash,"");
 assert.equal(process.env.NEXT_PUBLIC_APP_ENV,"nivedge-product-rehearsal");
 const owner=confirmed.intent.userId,id=confirmed.intent.id;
 const source=readFileSync("supabase/drafts/012_durable_fixture_execution.sql","utf8");
 assert.ok(source.includes("NOT AN EXECUTABLE MIGRATION")&&source.trim().endsWith("rollback;"));
 const ddl=source.replace(/^begin;\s*$/m,"").replace(/rollback;\s*$/,"");
 const restoreName="nivedge_fixture_restore_"+randomBytes(8).toString("hex");
 const container="supabase_db_nivedge-product-rehearsal";
 const inspect=spawnSync("docker",["inspect","--format","{{.Name}}",container],{encoding:"utf8",timeout:10000});
 assert.equal(inspect.status,0);assert.equal(inspect.stdout.trim(),"/"+container);
 const env={PATH:process.env.PATH,PGHOST:url.hostname,PGPORT:url.port,PGDATABASE:"postgres",PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password)};
 const value=v=>"convert_from(decode('"+Buffer.from(v).toString("hex")+"','hex'),'UTF8')";
 async function query(statement,database="postgres"){
   assert.ok(database==="postgres"||database===restoreName);
   return new Promise((resolve,reject)=>{
     const child=spawn("psql",["-X","-v","ON_ERROR_STOP=1","-qAt"],{env:{...env,PGDATABASE:database},stdio:["pipe","pipe","pipe"]});
     let out="";const timer=setTimeout(()=>{child.kill();reject(Error("Fixture SQL exceeded deadline."));},20000);
     child.stdout.on("data",v=>out+=v);child.stderr.on("data",()=>{});
     child.on("error",e=>{clearTimeout(timer);reject(e);});
     child.on("close",code=>{clearTimeout(timer);if(code!==0)reject(Error("Fixture SQL failed."));else resolve(out.trim());});
     child.stdin.on("error",()=>{});child.stdin.end(statement);
   });
 }
 function store(database="postgres"){
   return {
     async read(o,i){return JSON.parse(await query("select coalesce(private.read_fixture_execution_record("+value(o)+","+value(i)+"),'null'::jsonb)::text;",database));},
     async compareAndSwap(revision,next){return await query("select private.cas_fixture_execution_record("+value(next.intent.userId)+","+value(next.intent.id)+","+String(revision)+"::bigint,"+value(JSON.stringify(next))+"::jsonb)::text;",database)==="true";}
   };
 }
 assert.equal(sql("select (to_regclass('private.fixture_execution_records') is null)::text;"),"true");
 let installed=false,restoreCreated=false;
 try{
   sql("begin;\n"+ddl+"\ncommit;");installed=true;
   const repository=store(),service=create(repository);
   const registered=await service.register(confirmed.intent,confirmed.confirmation);assert.equal(registered.revision,1);
   const reserve=s=>s.dispatch(owner,id,1,"fixture-attempt",consumedAt,dispatchAt,permits());
   const raced=await Promise.allSettled([reserve(create(store())),reserve(create(store()))]);
   assert.equal(raced.filter(x=>x.status==="fulfilled").length,1);
   assert.equal(raced.filter(x=>x.status==="rejected").length,1);
   const reserved=await create(store()).read(owner,id);assert.equal(reserved.dispatches,1);assert.equal(reserved.revision,2);
   assert.equal(await create(store()).read("fixture-other",id),null);
   let writes=0;
   const lost=create({...repository,async compareAndSwap(revision,next){
     writes++;assert.equal(await repository.compareAndSwap(revision,next),true);throw Error("Fixture SQL commit response lost");
   }});
   await assert.rejects(lost.observe(owner,id,2,"2026-09-28T10:05:00+05:30","timeout"),/unconfirmed/);assert.equal(writes,1);
   const unknown=await create(store()).read(owner,id);assert.equal(unknown.intent.status,"unknown_reconciling");assert.equal(unknown.revision,3);
   assert.equal(await repository.compareAndSwap(2,{...unknown,revision:3}),false);
   assert.equal(await repository.compareAndSwap(3,{...unknown,revision:4,dispatches:0}),false);
   // Backup the fixture table alone, including only synthetic payloads.
   // Restore into a separate DB in the same disposable local container.
   await query("create database "+restoreName+";");restoreCreated=true;
   await query("create schema private;\n"+ddl,restoreName);
   const dump=spawnSync("docker",["exec",container,"pg_dump","-U","postgres","-d","postgres","--data-only","--table=private.fixture_execution_records","--no-owner","--no-privileges","--inserts"],{encoding:"utf8",timeout:20000,maxBuffer:1024*1024});
   assert.equal(dump.status,0,"Fixture-only pg_dump failed");assert.ok(dump.stdout.includes("INSERT INTO private.fixture_execution_records"));
   const restored=spawnSync("docker",["exec","-i",container,"psql","-X","-v","ON_ERROR_STOP=1","-qAt","-U","postgres","-d",restoreName],{input:dump.stdout,encoding:"utf8",timeout:20000,maxBuffer:1024*1024});
   assert.equal(restored.status,0,"Fixture-only pg_restore failed");
   const restoredService=create(store(restoreName));
   assert.deepEqual(await restoredService.read(owner,id),unknown);
   await assert.rejects(reserve(restoredService),/revision conflict/);
   const filled=await restoredService.reconcile(owner,id,3,"2026-09-28T10:06:00+05:30","filled");
   assert.equal(filled.intent.status,"filled");assert.equal(filled.dispatches,1);assert.equal(filled.revision,4);
   assert.equal((await create(store()).read(owner,id)).intent.status,"unknown_reconciling");
   assert.equal(await query("select (not has_table_privilege('authenticated','private.fixture_execution_records','SELECT,INSERT,UPDATE,DELETE') and not has_function_privilege('authenticated','private.cas_fixture_execution_record(text,text,bigint,jsonb)','EXECUTE') and (select relrowsecurity from pg_class where oid='private.fixture_execution_records'::regclass))::text;",restoreName),"true");
   console.log("Actual disposable PostgreSQL fixture: concurrent CAS, committed-response loss, separate database logical backup/restore, reconciliation and client denial passed.");
 }finally{
   if(restoreCreated)await query("drop database "+restoreName+";");
   if(installed)sql("drop function private.cas_fixture_execution_record(text,text,bigint,jsonb);drop function private.read_fixture_execution_record(text,text);drop table private.fixture_execution_records;");
 }
 assert.equal(sql("select (to_regclass('private.fixture_execution_records') is null)::text;"),"true");
}
