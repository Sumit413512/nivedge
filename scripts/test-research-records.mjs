import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const dir=mkdtempSync(join(tmpdir(),"nivedge-research-records-"));
try{
  const c=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/evidence/research-records.ts",
    "--target","ES2022","--module","commonjs","--rootDir","src","--outDir",dir,"--strict","--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
  assert.equal(c.status,0,c.stdout+c.stderr);
  const {emptyResearchHistory,appendAssumptionRevision,appendResearchObservation,replayResearchHistory}=createRequire(import.meta.url)(join(dir,"modules/evidence/research-records.js"));
  const scope={tenantId:"tenant-a",publicationId:"p1",contentSha256:"a".repeat(64),publishedAt:"2026-11-25T00:00:00Z"};
  const a={id:"a",maxEvidenceAgeMs:86400000};
  const b={id:"b",maxEvidenceAgeMs:86400000};
  const t1="2026-11-25T01:00:00Z",t2="2026-11-25T02:00:00Z",t3="2026-11-25T03:00:00Z",t4="2026-11-25T04:00:00Z";
  const empty=emptyResearchHistory(scope);
  const h1=appendAssumptionRevision(empty,scope,0,t1,[a]);
  assert.equal(empty.revisions.length,0);
  assert.throws(()=>appendAssumptionRevision(h1,scope,0,t2,[a]),/conflict/);
  assert.throws(()=>appendAssumptionRevision(h1,{...scope,tenantId:"tenant-b"},1,t2,[a]),/scope/);
  assert.throws(()=>appendAssumptionRevision(h1,{...scope,contentSha256:"b".repeat(64)},1,t2,[a]),/scope/);
  const obs={id:"e1",assumptionId:"a",sourceId:"source-1",observedAt:t1,availableAt:t1,recordedAt:t2,
    stance:"supports",sourceRights:"permitted",artifactSha256:"c".repeat(64)};
  const h2=appendResearchObservation(h1,scope,1,obs);
  assert.equal(h1.observations.length,0);
  assert.throws(()=>appendResearchObservation(h2,scope,1,obs),/history/);
  assert.throws(()=>appendResearchObservation(h1,scope,1,{...obs,sourceRights:"unconfirmed"}),/rights/);
  assert.throws(()=>appendResearchObservation(h1,scope,1,{...obs,recordedAt:t1,availableAt:t2}),/history/);
  assert.throws(()=>appendResearchObservation(h1,scope,1,{...obs,artifactSha256:"invalid"}),/history/);
  const h3=appendAssumptionRevision(h2,scope,1,t3,[b]);
  assert.throws(()=>appendAssumptionRevision(h3,scope,2,t4,[a]),/Retired/);
  assert.throws(()=>appendResearchObservation(h3,scope,2,{...obs,id:"e2",recordedAt:t4}),/active assumption/);
  const grants=new Set(["source-1"]);
  assert.equal((await replayResearchHistory(h3,scope,t1,grants)).replay.review.status,"incomplete");
  const prior=await replayResearchHistory(h3,scope,t2,grants);
  assert.equal(prior.revision,1);
  assert.equal(prior.replay.review.status,"evidence_current");
  assert.deepEqual(prior,await replayResearchHistory(h2,scope,t2,grants));
  assert.equal((await replayResearchHistory(h3,scope,t2,new Set())).replay.review.status,"incomplete");
  assert.equal((await replayResearchHistory(h3,scope,t3,grants)).revision,2);
  assert.equal((await replayResearchHistory(h3,scope,t3,grants)).replay.input.observations.length,0);
  assert.equal((await replayResearchHistory(h3,scope,scope.publishedAt,grants)).revision,0);
  await assert.rejects(replayResearchHistory(h3,{...scope,tenantId:"tenant-b"},t2,grants),/scope/);
  // Rehydrated history must enforce the same rules as append operations.
  await assert.rejects(replayResearchHistory({...h3,revisions:[...h3.revisions,{revision:3,recordedAt:t4,assumptions:[a]}]},scope,t4,grants),/Retired/);
  await assert.rejects(replayResearchHistory({...h2,observations:[{...obs,sourceRights:"unconfirmed"}]},scope,t2,grants),/history/);
  await assert.rejects(replayResearchHistory({...h1,revisions:[{...h1.revisions[0],recordedAt:scope.publishedAt}]},scope,t2,grants),/revision sequence/);
  // Exercise equal timestamps and the full persisted revision and observation caps.
  const fullRevisions = Array.from({length: 64}, (_, index) => ({
    revision: index + 1,
    recordedAt: `2026-11-25T01:00:00.${String(index + 1).padStart(9, "0")}Z`,
    assumptions: [a]
  }));
  const fullObservations = Array.from({length: 256}, (_, index) => ({
    ...obs, id: `e${index}`, recordedAt: fullRevisions[Math.floor(index / 4)].recordedAt
  }));
  const fullHistory = {scope, revisions: fullRevisions, observations: fullObservations};
  const firstCutoff = fullRevisions[0].recordedAt;
  const first = await replayResearchHistory(fullHistory, scope, firstCutoff, grants);
  assert.equal(first.revision, 1);
  assert.equal(first.artifacts.length, 4);
  const last = await replayResearchHistory(fullHistory, scope, fullRevisions.at(-1).recordedAt, grants);
  assert.equal(last.revision, 64);
  assert.equal(last.artifacts.length, 256);
  console.log("Research history: scope, revision conflicts, recorded-time cutoffs, retirement, current rights and replay fixtures passed.");
}finally{rmSync(dir,{recursive:true,force:true});}
