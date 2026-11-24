import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";

const path="src/modules/opportunities/development-comparison.ts";
const temp=mkdtempSync(join(tmpdir(),"nivedge-compare-"));
try {
  const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),path,"--target","ES2022","--module","commonjs","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
  if(compile.error) throw compile.error;
  assert.equal(compile.status,0,compile.stdout+compile.stderr);
  const {parseComparisonIds,bindComparisonPublications}=createRequire(import.meta.url)(join(temp,"development-comparison.js"));
  const a="aaaaaaaa-0000-4000-8000-000000000001", b="bbbbbbbb-0000-4000-8000-000000000002", c="cccccccc-0000-4000-8000-000000000003";
  assert.deepEqual(parseComparisonIds([a.toUpperCase(),b]),[a,b]);
  assert.deepEqual(parseComparisonIds([a,b,c]),[a,b,c]);
  for(const invalid of [null,a,[],[a],[a,a.toUpperCase()],[a,b,c,a],[a,{}],[a,"invalid"],[a,,b]]) assert.equal(parseComparisonIds(invalid),null);
  const make=(id)=>({id,title:"Fixture publication",symbol:"TEST",author_name:"Fixture author",published_at:"2026-11-22T00:00:00Z",thesis:"Fixture thesis",risks:"Fixture risks",paper_market:"NSE",paper_direction:"long"});
  const first=make(a),second=make(b),third=make(c);
  assert.deepEqual(bindComparisonPublications([a,b],[second,first]),[first,second]);
  assert.deepEqual(bindComparisonPublications([c,b,a],[first,third,second]),[third,second,first]);
  assert.deepEqual(bindComparisonPublications([a,b],[first,{...second,paper_market:null,paper_direction:null}]),[first,{...second,paper_market:null,paper_direction:null}]);
  for(const rows of [[first],[first,first],[first,third],[first,second,third],[first,null],[first,{...second,id:"bad"}],[first,{...second,risks:""}],[first,{...second,published_at:"bad"}],[first,{...second,paper_direction:"other"}],[first,{...second,paper_market:null}]]) assert.equal(bindComparisonPublications([a,b],rows),null);
  const page=readFileSync("src/app/development/opportunities/compare/page.tsx","utf8");
  assert.ok(page.indexOf("await getApprovedDevelopmentAccount()")<page.indexOf(".from("));
  assert.ok(page.includes('from("development_opportunity_publications")')&&page.includes('.in("id", [...ids])')&&page.includes("bindComparisonPublications"));
  assert.ok(page.includes("Broker performance")&&page.includes("Not available")&&page.includes("not a ranking"));
  for(const forbidden of ["service_role","createClient(","raw_app_meta_data","development_opportunity_drafts","development_expert_decisions","submitOrder("]) assert.ok(!page.includes(forbidden),forbidden);
  console.log("Reviewed opportunity comparison validation, authorization composition and missing-record tests passed.");
} finally {rmSync(temp,{recursive:true,force:true});}
