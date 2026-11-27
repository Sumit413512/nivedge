import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
const dir=mkdtempSync(join(tmpdir(),"nivedge-research-audit-"));
try {
  const c=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/evidence/research-audit.ts",
    "--target","ES2022","--module","commonjs","--rootDir","src","--outDir",dir,"--strict","--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
  assert.equal(c.status,0,c.stdout+c.stderr);
  const load=createRequire(import.meta.url);
  const {emptyResearchHistory,appendAssumptionRevision,appendResearchObservation}=load(join(dir,"modules/evidence/research-records.js"));
  const {createResearchAudit,verifyResearchAudit,MAX_RESEARCH_AUDIT_BYTES}=load(join(dir,"modules/evidence/research-audit.js"));
  const scope={tenantId:"tenant-a",publicationId:"p1",contentSha256:"a".repeat(64),publishedAt:"2026-11-25T00:00:00Z"};
  const a={id:"a",maxEvidenceAgeMs:86400000};
  const t1="2026-11-25T01:00:00Z",t2="2026-11-25T02:00:00Z",t3="2026-11-25T03:00:00Z";
  const h1=appendAssumptionRevision(emptyResearchHistory(scope),scope,0,t1,[a]);
  const obs={id:"e1",assumptionId:"a",sourceId:"s1",observedAt:t1,availableAt:t1,recordedAt:t2,
    stance:"supports",sourceRights:"permitted",artifactSha256:"c".repeat(64)};
  const h2=appendResearchObservation(h1,scope,1,obs);
  const h3=appendResearchObservation(h2,scope,1,{...obs,id:"e2",sourceId:"s2",recordedAt:t3});
  const grants=new Set(["s1","s2"]);
  const audit=await createResearchAudit(h3,scope,t2,grants);
  const {auditSha256,...payload}=audit;
  assert.equal(auditSha256,createHash("sha256").update(JSON.stringify(payload)).digest("hex"));
  assert.deepEqual(audit.artifacts,[{observationId:"e1",artifactSha256:obs.artifactSha256,recordedAt:t2}]);
  assert.deepEqual(audit,await createResearchAudit(h2,scope,t2,grants));
  assert.equal(audit.independentlyAuthenticated,false);
  const verify=(text,history=h3,s=scope,rights=grants,digest=auditSha256)=>verifyResearchAudit(text,history,s,t2,rights,digest);
  const canonical = JSON.stringify(audit);
  assert.equal(await verify(canonical),true);
  assert.equal(await verify(JSON.stringify(audit, null, 2)),false);
  assert.equal(await verify(` ${canonical}`),false);
  assert.equal(await verify(canonical.replace('"revision":1', '"revision":1,"revision":1')),false);
  assert.equal(await verify(JSON.stringify({...audit, replay: {...audit.replay, replaySha256: "d".repeat(64)}})),false);
  assert.equal(await verify(JSON.stringify(audit),h3,scope,new Set()),false);
  assert.equal(await verify(JSON.stringify(audit),h3,{...scope,tenantId:"tenant-b"}),false);
  assert.equal(await verify(JSON.stringify(audit),h3,scope,grants,"d".repeat(64)),false);
  for(const bad of [{...audit,revision:2},{...audit,tenantId:"tenant-b"},{...audit,independentlyAuthenticated:true},
    {...audit,artifacts:[{...audit.artifacts[0],artifactSha256:"d".repeat(64)}]},{...audit,extra:true}]) {
    assert.equal(await verify(JSON.stringify(bad)),false);
  }
  assert.equal(await verify("x".repeat(MAX_RESEARCH_AUDIT_BYTES+1)),false);
  const changed=appendResearchObservation(h1,scope,1,{...obs,artifactSha256:"d".repeat(64)});
  assert.notEqual((await createResearchAudit(changed,scope,t2,grants)).auditSha256,auditSha256);
  assert.equal(await verify(JSON.stringify(audit),changed),false);
  const denied=await createResearchAudit(h3,scope,t3,new Set(["s1"]));
  assert.equal(denied.artifacts.length,1);
  assert.equal(denied.replay.input.observations.length,1);
  console.log("Research audit: artifact binding, tenant, revision, historical cutoff, current rights and trusted digest verified.");
}finally{rmSync(dir,{recursive:true,force:true});}
