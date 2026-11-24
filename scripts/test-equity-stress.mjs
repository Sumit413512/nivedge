import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";

const path = "src/domain/equity-stress.ts";
const source = readFileSync(path,"utf8");
const temp = mkdtempSync(join(tmpdir(),"nivedge-equity-stress-"));
try {
const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),path,"--target","ES2022","--module","commonjs","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
if(compile.error) throw compile.error;
assert.equal(compile.status,0,compile.stdout+compile.stderr);
const {calculateEquityStress,stressMethodology}=createRequire(import.meta.url)(join(temp,"equity-stress.js"));
const base={entry:"100",exit:"110",quantity:"10",costs:"5",adverseBps:"100"};
assert.equal(stressMethodology,"equity-what-if-v1");
const run=(side,inputs)=>{const result=calculateEquityStress(side,inputs);assert.equal(result.status,"ok");return result.rows;};
const long=run("long",base);
assert.deepEqual(long.map(r=>[r.basePaise,r.stressedPaise]),[[9500,8500],[9500,8400],[9500,6900],[9500,9000],[9500,4500]]);
const short=run("short",{...base,entry:"110",exit:"100"});
assert.deepEqual(short.map(r=>[r.basePaise,r.stressedPaise]),[[9500,8400],[9500,8500],[9500,6900],[9500,9000],[9500,4500]]);
const loss=run("long",{...base,entry:"110",exit:"100"});
assert.equal(loss[0].basePaise,-10500);
assert.equal(loss[4].stressedPaise,-5500);
assert.deepEqual(run("long",{...base,entry:"0.01",exit:"0.01",quantity:"1",costs:"0",adverseBps:"5000"}).map(r=>r.stressedPaise),[-1,0,-1,0,0]);
for(const [key,values] of Object.entries({
 entry:["","0","-1","NaN","1e2","1.001","1000000.01"," 100"],
 exit:["","0","Infinity","-1"],quantity:["","0","1.2","1000001","1e2"],
 costs:["","-1","1000000.01","1.001"],adverseBps:["","0","5001","0.5","NaN"]
})) for(const value of values) assert.equal(calculateEquityStress("long",{...base,[key]:value}).status,"invalid",key+":"+value);
assert.equal(calculateEquityStress("invalid",base).status,"invalid");
for(const r of run("short",{entry:"1000000",exit:"0.01",quantity:"1000000",costs:"1000000",adverseBps:"5000"})){
 assert.ok(Number.isSafeInteger(r.basePaise));assert.ok(Number.isSafeInteger(r.stressedPaise));
}
assert.equal(new Set(long.map(r=>r.id)).size,5);
assert.deepEqual(run("long",base),long);
assert.deepEqual(base,{entry:"100",exit:"110",quantity:"10",costs:"5",adverseBps:"100"});
const ui=readFileSync("src/app/development/opportunities/[id]/stress-lab.tsx","utf8");
const detail=readFileSync("src/app/development/opportunities/[id]/page.tsx","utf8");
assert.ok(detail.includes("getApprovedDevelopmentAccount()")&&detail.includes("DevelopmentStressLab")&&detail.includes("data.paper_direction"));
assert.ok(ui.includes("setRows([])")&&ui.includes("No live price")&&ui.includes("No data is saved"));
for(const forbidden of ["fetch(","localStorage","sessionStorage","submitOrder(","createClient(","supabase."]) assert.ok(!source.includes(forbidden)&&!ui.includes(forbidden),forbidden);
console.log("Equity Stress Lab deterministic long/short, validation, range, rounding, isolation and presentation-contract tests passed.");

} finally { rmSync(temp,{recursive:true,force:true}); }
