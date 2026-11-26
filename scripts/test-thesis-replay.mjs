import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
const dir = mkdtempSync(join(tmpdir(),"nivedge-thesis-replay-"));
try {
  const c=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),
    "src/modules/evidence/thesis-replay.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",dir,
    "--strict","--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
  assert.equal(c.status,0,c.stdout+c.stderr);
  const {createThesisReplay,verifyThesisReplay,MAX_THESIS_REPLAY_BYTES}=createRequire(import.meta.url)(join(dir,"modules/evidence/thesis-replay.js"));
  const a={id:"a",maxEvidenceAgeMs:86400000}, b={id:"b",maxEvidenceAgeMs:86400000};
  const input={publicationId:"fixture",contentSha256:"a".repeat(64),publishedAt:"2026-11-25T00:00:00Z",asOf:"2026-11-26T00:00:00Z",assumptions:[b,a],observations:[]};
  const item={id:"e1",assumptionId:"a",sourceId:"s1",observedAt:"2026-11-25T00:00:00Z",availableAt:"2026-11-25T01:00:00Z",stance:"supports",sourceRights:"permitted"};
  const contrary={...item,id:"e2",stance:"contradicts"};
  const stale={...item,id:"e3",observedAt:"2026-11-24T00:00:00Z"};
  const future={...item,id:"future",sourceId:"future-source",availableAt:"2026-11-26T00:00:00.000000001Z"};
  const unlicensed={...item,id:"unlicensed",sourceId:"unlicensed-source",sourceRights:"unconfirmed"};
  const record=await createThesisReplay({...input,observations:[future,contrary,item,stale,unlicensed]});
  const {replaySha256,...payload}=record;
  assert.equal(replaySha256,createHash("sha256").update(JSON.stringify(payload)).digest("hex"));
  assert.deepEqual(record,await createThesisReplay({...input,assumptions:[a,b],observations:[stale,item,contrary]}));
  assert.equal(record.review.status,"review_required");
  assert.equal(record.review.executionPermission,false);
  assert.deepEqual(record.input.observations.map(x=>x.id),["e1","e2","e3"]);
  assert.equal(JSON.stringify(record).includes("future-source"),false);
  assert.equal(JSON.stringify(record).includes("unlicensed-source"),false);
  assert.equal(await verifyThesisReplay(JSON.stringify(record),replaySha256),true);
  assert.equal(await verifyThesisReplay(JSON.stringify(record),"b".repeat(64)),false);
  assert.equal(await verifyThesisReplay(JSON.stringify({replaySha256,...payload})),true);
  for(const bad of [{...record,independentlyAuthenticated:true},{...record,extra:"bad"},
    {...record,review:{...record.review,executionPermission:true}},
    {...record,input:{...record.input,assumptions:[{...a,maxEvidenceAgeMs:1},b]}},
    {...record,input:{...record.input,observations:[...record.input.observations,future]}}]) {
    assert.equal(await verifyThesisReplay(JSON.stringify(bad)),false);
  }
  assert.equal(await verifyThesisReplay("x".repeat(MAX_THESIS_REPLAY_BYTES+1)),false);
  assert.equal(await verifyThesisReplay("{"),false);
  assert.notEqual((await createThesisReplay({...input,observations:[item]})).replaySha256,replaySha256);
  const projected=await createThesisReplay({...input,observations:[{...item,privateNote:"never retained"}]});
  assert.equal(JSON.stringify(projected).includes("privateNote"),false);
  console.log("Thesis replay: canonical ordering, cutoff and rights projection, deterministic digest, tamper checks and bounds passed.");
} finally {rmSync(dir,{recursive:true,force:true});}
