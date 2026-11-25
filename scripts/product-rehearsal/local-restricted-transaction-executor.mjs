// Disposable loopback test executor. No hosted SQL credentials or external network.
// Each callback runs in one real PostgreSQL transaction; no automatic retry.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {randomBytes} from "node:crypto";

const role="nivedge_broker_runtime";
const setupStatements=new Set(["set local statement_timeout = '8s'","set local lock_timeout = '2s'","set local role "+role]);
const allowed=new Set([
 "select set_config('request.jwt.claims',$1::text,true) as configured",
 "select private.runtime_issue_broker_state($1::uuid,$2::text,$3::uuid,$4::text,$5::bigint,$6::bigint) as issued",
 "select * from private.runtime_consume_broker_state($1::uuid,$2::text,$3::uuid,$4::text,$5::bigint)",
 "select private.runtime_replace_broker_credential($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint,$6::text,$7::text,$8::text,$9::bigint) as status",
 "select * from private.runtime_read_broker_credential($1::uuid,$2::uuid,$3::uuid,$4::text)",
 "select private.runtime_disable_broker_connection($1::uuid,$2::uuid,$3::uuid,$4::text) as status",
 "select private.runtime_record_broker_capture($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::jsonb) as receipt",
 "select * from private.runtime_recover_broker_capture($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::jsonb)"
]);
export function createLocalRestrictedExecutor(){
 const db=new URL(process.env.NIVEDGE_PRODUCT_REHEARSAL_DB_URL??"");
 assert.equal(db.protocol,"postgresql:");assert.equal(db.hostname,"127.0.0.1");assert.equal(db.port,"55432");
 assert.equal(db.pathname,"/postgres");assert.equal(db.search,"");assert.equal(db.hash,"");
 assert.equal(process.env.NEXT_PUBLIC_APP_ENV,"nivedge-product-rehearsal");
 assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:55431");
 let count=0;
 return {
  projectRef:"pnnnujpxugsuiqmcatcz",
  get transactions(){return count;},
  async transaction(work){
   count++;
   const child=spawn("psql",["-X","-qAt","-v","ON_ERROR_STOP=1","--no-password"],{stdio:["pipe","pipe","pipe"],env:{
     PATH:process.env.PATH,PGHOST:db.hostname,PGPORT:db.port,PGDATABASE:"postgres",PGUSER:decodeURIComponent(db.username),PGPASSWORD:decodeURIComponent(db.password)
   }});
   const lines=createInterface({input:child.stdout});let pending=null,closed=false;
   function fail(){if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error("Restricted fixture SQL failed."));}}
   child.stderr.on("data",()=>{}); // Never print claims or query arguments.
   child.stdin.on("error",fail);child.on("error",()=>{closed=true;fail();});child.on("close",()=>{closed=true;fail();});
   lines.on("line",line=>{
     if(!pending)return;
     if(line===pending.marker){const p=pending;pending=null;clearTimeout(p.timer);p.resolve(p.lines.join("\n").trim());}
     else pending.lines.push(line);
   });
   const send=statement=>new Promise((resolve,reject)=>{
     if(closed||pending){reject(Error("Fixture transaction unavailable."));return;}
     const marker="NIVEDGE_FIXTURE_END_"+randomBytes(12).toString("hex");
     const timer=setTimeout(()=>{fail();child.kill();},15000);
     pending={marker,resolve,reject,lines:[],timer};
     child.stdin.write(statement+"\n\\echo "+marker+"\n");
   });
   try{
     await send("begin; grant "+role+" to current_user with set true;");
     const tx={async query(statement,parameters){
       if(setupStatements.has(statement)){assert.equal(parameters.length,0);await send(statement+";");return [];}
       assert.ok(allowed.has(statement),"Unexpected restricted fixture statement");
       const bound=statement.replace(/\$(\d+)/g,(_,n)=>{
         const v=parameters[Number(n)-1];assert.equal(typeof v,"string");assert.ok(Buffer.byteLength(v)<=2097152);
         return "convert_from(decode('"+Buffer.from(v).toString("hex")+"','hex'),'UTF8')";
       });
       return JSON.parse(await send("select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)::text from ("+bound+") t;"));
     }};
     const result=await work(tx);
     // The fixture's admin membership is temporary; commit only after
     // resetting the runtime role and removing its SET option.
     await send("reset role; revoke set option for "+role+" from current_user; commit;");
     return result;
   }catch(e){
     if(!closed)await send("rollback;").catch(()=>{});
     throw e;
   }finally{lines.close();child.stdin.end();if(!closed)child.kill();}
  }
 };
}
