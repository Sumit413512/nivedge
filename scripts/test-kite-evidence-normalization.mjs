import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-kite-evidence-"));
try{
  const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/kite-evidence-normalizer.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000,windowsHide:true});
  if(compilation.error)throw compilation.error;
  assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
  const {normalizeKiteEquityEvidence:normalize}=createRequire(import.meta.url)(join(temp,"modules/brokers/kite-evidence-normalizer.js"));
  const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const scope={ownerId:id(1),connectionId:id(2),sourceReference:"fixture-capture-1",capturedAt:"2026-11-25T10:00:00Z",tradingDate:"2026-11-25"};
  const common={exchange:"NSE",tradingsymbol:"FIXTURE",instrument_token:42,transaction_type:"BUY",product:"CNC"};
  const order={...common,order_id:"fixture-order-1",exchange_order_id:"exchange-order-1",quantity:10,filled_quantity:10,status:"COMPLETE"};
  const pending={...order,order_id:"fixture-order-2",exchange_order_id:null,quantity:20,filled_quantity:0,status:"OPEN"};
  const trade={...common,trade_id:"fixture-trade-1",order_id:order.order_id,exchange_order_id:order.exchange_order_id,quantity:6,average_price:100.25,fill_timestamp:"2026-11-25 14:30:00"};
  const trade2={...trade,trade_id:"fixture-trade-2",quantity:4,average_price:100.30};
  const wrap=data=>({status:"success",data});
  const run=(os,ts,sc=scope)=>normalize(sc,wrap(os),wrap(ts));
  const full=await run([order,pending],[trade,trade2]);
  assert.equal(full.orders.length,2);assert.equal(full.trades.length,2);
  assert.equal(full.trades[0].fillPricePaise,10025);assert.equal(full.trades[0].filledAt,"2026-11-25T09:00:00.000Z");
  assert.deepEqual(full.coverage,{reportedFilledOrders:1,quantityMatchedFilledOrders:1});
  assert.equal(full.publicPerformanceAllowed,false);assert.equal(full.sourceCoverage,"unknown");
  assert.match(full.digest,/^[a-f0-9]{64}$/);
  const duplicates=await run([pending,order,{...order}],[trade2,trade,{...trade}]);
  assert.equal(duplicates.digest,full.digest);assert.equal(duplicates.duplicateOrderRows,1);assert.equal(duplicates.duplicateTradeRows,1);
  const incomplete=await run([order],[trade]);
  assert.equal(incomplete.reconciliation[0].status,"incomplete");assert.equal(incomplete.reconciliation[0].evidencedQuantity,6);
  const empty=await run([],[]);assert.equal(empty.orders.length,0);assert.equal(empty.sourceCoverage,"unknown");
  assert.notEqual((await run([order,pending],[trade,trade2],{...scope,connectionId:id(3)})).digest,full.digest);
  assert.notEqual((await run([order,pending],[trade,{...trade2,average_price:101}])).digest,full.digest);
  const minimized=await run([{...order,access_token:"fixture-do-not-retain"}],[{...trade,unrelated:"fixture-do-not-retain"}],{...scope,accessToken:"fixture-do-not-retain"});
  assert.ok(!JSON.stringify(minimized).includes("fixture-do-not-retain"));
  for(const change of [{quantity:11},{quantity:0},{filled_quantity:9},{status:"REJECTED"},{exchange_order_id:null},{exchange:"NFO"}])
    await assert.rejects(run([{...order,...change}],[trade,trade2]),TypeError);
  for(const change of [{order_id:"missing"},{exchange_order_id:"different"},{tradingsymbol:"OTHER"},{instrument_token:43},
    {transaction_type:"SELL"},{product:"MIS"},{quantity:11},{average_price:100.123},{average_price:NaN},
    {fill_timestamp:"2026-11-25 15:31:00"},{fill_timestamp:"2026-11-24 14:30:00"},{filled:5}])
    await assert.rejects(run([order],[{...trade,...change}]),TypeError);
  await assert.rejects(run([order,{...order,quantity:20}],[trade]),TypeError);
  await assert.rejects(run([order],[trade,{...trade,average_price:101}]),TypeError);
  await assert.rejects(run([order],[trade],{...scope,tradingDate:"2026-11-24"}),TypeError);
  await assert.rejects(run(Array(2001).fill(order),[]),TypeError);
  await assert.rejects(normalize(scope,{status:"error"},wrap([])),TypeError);
  console.log("Kite evidence normalization: scoped identity, IST day, exact dedup, partial coverage, conflict rejection and source minimization passed.");
}finally{rmSync(temp,{recursive:true,force:true});}
