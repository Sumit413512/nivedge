import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const dir = mkdtempSync(join(tmpdir(), "nivedge-thesis-review-"));
try {
  const compiled = spawnSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"),
    "src/modules/evidence/thesis-review.ts", "--target", "ES2022", "--module", "commonjs",
    "--rootDir", "src", "--outDir", dir, "--strict", "--skipLibCheck", "--ignoreConfig"], {encoding:"utf8",timeout:60000});
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const {evaluateThesis} = createRequire(import.meta.url)(join(dir, "modules/evidence/thesis-review.js"));
  const baseline = {publicationId:"fixture",contentSha256:"a".repeat(64),publishedAt:"2026-11-25T00:00:00Z",
    asOf:"2026-11-26T00:00:00Z",assumptions:[{id:"demand",maxEvidenceAgeMs:86400000}],observations:[]};
  const item = {id:"e1",assumptionId:"demand",sourceId:"fixture-source",observedAt:"2026-11-25T00:00:00Z",
    availableAt:"2026-11-25T01:00:00Z",stance:"supports",sourceRights:"permitted"};
  const evaluate = observations => evaluateThesis({...baseline,observations});
  assert.equal(evaluateThesis({...baseline,assumptions:[]}).status,"unassessed");
  assert.equal(evaluate([]).status,"incomplete");
  assert.equal(evaluate([item]).status,"evidence_current");
  assert.equal(evaluate([item]).executionPermission,false);
  assert.equal(evaluate([item]).publicationAgeMs,86400000);
  assert.equal(evaluate([{...item,stance:"contradicts"}]).status,"review_required");
  const contrary = {...item,id:"e2",stance:"contradicts"};
  const conflicting = evaluate([item,contrary]);
  assert.equal(conflicting.assumptions[0].status,"conflicting");
  assert.deepEqual(conflicting,evaluate([contrary,item]));
  assert.deepEqual(conflicting.assumptions[0].contradictingEvidenceIds,["e2"]);
  assert.equal(evaluate([{...item,stance:"neutral"}]).assumptions[0].status,"unassessed");
  assert.equal(evaluate([{...item,observedAt:"2026-11-24T23:59:59.999999999Z"}]).assumptions[0].status,"stale");
  assert.equal(evaluate([{...item,observedAt:"2026-11-25T05:30:00+05:30"}]).status,"evidence_current");
  assert.deepEqual(evaluate([{...item,availableAt:"2026-11-26T00:00:00.000000001Z"}]),evaluate([]));
  assert.deepEqual(evaluate([{...item,sourceRights:"unconfirmed"}]),evaluate([]));
  assert.deepEqual(evaluate([item,{...contrary,availableAt:"2026-11-27T00:00:00Z"}]),evaluate([item]));
  assert.throws(()=>evaluate([item,item]),TypeError);
  assert.throws(()=>evaluate([{...item,assumptionId:"unknown"}]),TypeError);
  assert.throws(()=>evaluate([{...item,stance:"invented"}]),TypeError);
  assert.throws(()=>evaluate([{...item,availableAt:"2026-11-24T00:00:00Z"}]),RangeError);
  assert.throws(()=>evaluate([{...item,observedAt:"2026-02-30T00:00:00Z"}]),TypeError);
  assert.throws(()=>evaluateThesis({...baseline,asOf:"2026-11-24T00:00:00Z"}),RangeError);
  assert.throws(()=>evaluateThesis({...baseline,contentSha256:"invalid"}),TypeError);
  assert.throws(()=>evaluateThesis({...baseline,assumptions:[{id:"demand",maxEvidenceAgeMs:0}]}),TypeError);
  assert.throws(()=>evaluateThesis({...baseline,assumptions:Array(33).fill(baseline.assumptions[0])}),RangeError);
  assert.throws(()=>evaluate(Array(257).fill(item)),RangeError);
  const multi={...baseline,assumptions:[{id:"z",maxEvidenceAgeMs:1000},...baseline.assumptions]};
  assert.deepEqual(evaluateThesis(multi),evaluateThesis({...multi,assumptions:[...multi.assumptions].reverse()}));
  assert.equal(evaluateThesis({...multi,observations:[item]}).status,"incomplete");
  const wrapper=readFileSync("src/modules/evidence/development-thesis-review-server.ts","utf8");
  assert.match(wrapper,/import "server-only"/);
  const page=readFileSync("src/app/development/opportunities/[id]/page.tsx","utf8");
  assert.ok(page.indexOf("await getApprovedDevelopmentAccount()")<page.indexOf("reviewDevelopmentPublication(provenance,"));
  console.log("Thesis review: deterministic replay, evidence staleness, counter-evidence, rights, bounded inputs and server boundary verified.");
} finally { rmSync(dir,{recursive:true,force:true}); }
