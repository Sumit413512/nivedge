import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";

const temp=mkdtempSync(join(tmpdir(),"nivedge-evidence-"));
try {
  const compile=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),
    "src/modules/evidence/development-publication-provenance.ts","src/modules/evidence/development-publication-manifest.ts","src/modules/paper-trading/closed-paper-audit.ts",
    "--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
  if(compile.error)throw compile.error;
  assert.equal(compile.status,0,compile.stdout+compile.stderr);
  const require=createRequire(import.meta.url);
  const {createPublicationProvenance,summarizeVisibleAuthors,publicationEvidenceVersion}=require(join(temp,"modules/evidence/development-publication-provenance.js"));
  const {auditClosedPaperResults,closedPaperAuditVersion}=require(join(temp,"modules/paper-trading/closed-paper-audit.js"));
  const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const first={id:id(1),expert_application_id:id(10),author_name:"Fixture author",title:"Fixture title",symbol:"TEST",thesis:"Fixture thesis",risks:"Fixture risks",
    published_at:"2026-11-22T00:00:00.123456Z",paper_market:"NSE",paper_direction:"long"};
  const second={...first,id:id(2),symbol:"TEST2",published_at:"2026-11-23T00:00:00Z"};
  const third={...first,id:id(3),expert_application_id:id(11),author_name:"Other author",paper_market:null,paper_direction:null};
  const p=await createPublicationProvenance(first);
  assert.equal(p.contentSha256,createHash("sha256").update(JSON.stringify([publicationEvidenceVersion,first.id,first.expert_application_id,first.published_at,
    first.author_name,first.title,first.symbol,first.thesis,first.risks,first.paper_market,first.paper_direction])).digest("hex"));
  assert.deepEqual(await createPublicationProvenance({...first}),p);
  assert.equal(p.performanceCoverage,null);assert.equal(p.brokerEvidence,"unavailable");assert.equal(p.regulatoryPerformanceVerification,"unavailable");
  for(const patch of [{title:"Changed title"},{thesis:"Changed thesis"},{risks:"Changed risk"},{paper_direction:"short"},{expert_application_id:id(12)},{published_at:"2026-11-22T00:00:00.123457Z"}])
    assert.notEqual((await createPublicationProvenance({...first,...patch})).contentSha256,p.contentSha256);
  for(const patch of [{id:"bad"},{expert_application_id:"bad"},{published_at:"2026-02-30T00:00:00Z"},{paper_market:null},{risks:" "}])
    await assert.rejects(createPublicationProvenance({...first,...patch}),TypeError);
  const {createPublicationManifest,verifyPublicationManifest,serializePublicationManifest,PublicationManifestCapacityError,PUBLICATION_MANIFEST_MAX_BYTES}=require(join(temp,"modules/evidence/development-publication-manifest.js"));
  const manifest=await createPublicationManifest({...first,privateReviewerNote:"never exported"});
  assert.deepEqual(manifest.snapshot,first);assert.deepEqual(manifest.provenance,p);
  assert.ok(await verifyPublicationManifest(manifest));
  assert.ok(await verifyPublicationManifest(JSON.parse(JSON.stringify(manifest))));
  for(const bad of [{...manifest,publicPerformanceAllowed:true},{...manifest,independentlyAuthenticated:true},
    {...manifest,snapshot:{...first,thesis:"modified"}},{...manifest,snapshot:{...first,privateReviewerNote:"unexpected"}},
    {...manifest,provenance:{...p,contentSha256:"a".repeat(64)}},{...manifest,provenance:{...p,brokerEvidence:"verified"}},
    {...manifest,snapshot:{...first,thesis:"x".repeat(40000)}}])assert.equal(await verifyPublicationManifest(bad),false);
  assert.deepEqual(JSON.parse(serializePublicationManifest(manifest)),manifest);
  assert.equal(PUBLICATION_MANIFEST_MAX_BYTES,32768);
  for(const thesis of ["x".repeat(40000),"€".repeat(12000),"\\".repeat(17000)]){
    await assert.rejects(createPublicationManifest({...first,thesis}),PublicationManifestCapacityError);
    assert.equal(await verifyPublicationManifest({...manifest,snapshot:{...first,thesis}}),false);
  }
  // Find the exact boundary including the pretty-printed envelope, not just snapshot bytes.
  let lo=1,hi=32768;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    try{await createPublicationManifest({...first,thesis:"x".repeat(mid)});lo=mid;}
    catch(e){assert.ok(e instanceof PublicationManifestCapacityError);hi=mid-1;}
  }
  const boundary=await createPublicationManifest({...first,thesis:"x".repeat(lo)});
  assert.equal(Buffer.byteLength(serializePublicationManifest(boundary)),PUBLICATION_MANIFEST_MAX_BYTES);
  assert.equal(await verifyPublicationManifest(boundary),true);
  await assert.rejects(createPublicationManifest({...first,thesis:"x".repeat(lo+1)}),PublicationManifestCapacityError);
  assert.equal(await verifyPublicationManifest({...manifest,snapshot:{...first,paper_market:{},paper_direction:"long"}}),false);
  const authors=summarizeVisibleAuthors([third,first,second]);
  assert.deepEqual(authors,summarizeVisibleAuthors([second,third,first]));
  assert.equal(authors.length,2);assert.equal(authors[0].authorId,id(10));assert.equal(authors[0].visiblePublicationCount,2);
  assert.deepEqual(authors[0].instruments,["TEST","TEST2"]);assert.equal(authors[0].latestPublicationId,second.id);
  assert.deepEqual(summarizeVisibleAuthors([]),[]);
  assert.throws(()=>summarizeVisibleAuthors([first,first]),TypeError);
  assert.throws(()=>summarizeVisibleAuthors(Array(101).fill(first)),RangeError);
  const row={requestId:"r1",positionId:"p1",opportunityVersionId:"v1",revision:4,direction:"long",quantity:10,entryPrice:100,exitPrice:110,
    entrySimulatedCharges:2,exitSimulatedCharges:3,closedAt:"2026-11-23T00:00:00Z",grossRealizedPnl:100,netRealizedPnl:95};
  const short={...row,requestId:"r2",positionId:"p2",direction:"short",entryPrice:110,exitPrice:105,grossRealizedPnl:50,netRealizedPnl:45};
  const loss={...row,requestId:"r3",positionId:"p3",entryPrice:110,exitPrice:100,grossRealizedPnl:-100,netRealizedPnl:-105};
  const portfolio={closedTrades:[short,row,loss],summary:{closedTrades:3,grossRealizedPnl:50,realizedSimulatedCharges:15,netRealizedPnl:35}};
  const report=await auditClosedPaperResults(portfolio);
  assert.equal(report.methodologyVersion,closedPaperAuditVersion);assert.equal(report.executionMode,"paper");
  assert.equal(report.recordCount,3);assert.deepEqual([report.gross,report.charges,report.net],[50,15,35]);
  assert.deepEqual(await auditClosedPaperResults({...portfolio,closedTrades:[loss,short,row]}),report);
  assert.equal(report.inputHash,createHash("sha256").update(JSON.stringify([closedPaperAuditVersion,report.inputs.map(x=>[x.requestId,x.positionId,x.opportunityVersionId,x.revision,x.direction,x.quantity,x.entry,x.exit,x.entryCharge,x.exitCharge,x.closedAt])])).digest("hex"));
  assert.notEqual((await auditClosedPaperResults({...portfolio,closedTrades:[{...row,revision:5},short,loss]})).inputHash,report.inputHash);
  for(const change of [{grossRealizedPnl:101},{netRealizedPnl:96},{entryPrice:0},{quantity:0},{exitSimulatedCharges:-1},{exitPrice:NaN},{closedAt:"bad"}])
    await assert.rejects(auditClosedPaperResults({...portfolio,closedTrades:[{...row,...change},short,loss]}),TypeError);
  await assert.rejects(auditClosedPaperResults({...portfolio,closedTrades:[row,row,loss]}),TypeError);
  await assert.rejects(auditClosedPaperResults({...portfolio,summary:{...portfolio.summary,netRealizedPnl:36}}),TypeError);
  const empty=await auditClosedPaperResults({closedTrades:[],summary:{closedTrades:0,grossRealizedPnl:0,realizedSimulatedCharges:0,netRealizedPnl:0}});
  assert.equal(empty.recordCount,0);assert.equal(empty.net,0);
  const expertPage=readFileSync("src/app/development/experts/page.tsx","utf8");
  assert.ok(expertPage.indexOf("await getApprovedDevelopmentAccount()")<expertPage.indexOf(".from("));
  assert.ok(expertPage.includes('from("development_opportunity_publications")')&&expertPage.includes(".limit(101)")&&expertPage.includes("slice(0,100)"));
  for(const forbidden of ["development_expert_applications","development_expert_decisions","service_role","createClient("])assert.ok(!expertPage.includes(forbidden),forbidden);
  const portfolioPage=readFileSync("src/app/development/paper/portfolio/portfolio.tsx","utf8");
  assert.ok(portfolioPage.includes("auditClosedPaperResults(next)")&&portfolioPage.includes("!failed && paused === null")&&portfolioPage.includes("Download calculation audit"));
  console.log("Development provenance, author discovery and paper result audit regression tests passed.");
} finally {rmSync(temp,{recursive:true,force:true});}
