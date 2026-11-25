import assert from "node:assert/strict";
import {spawnSync,spawn} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync,cpSync} from "node:fs";
import {DatabaseSync,backup} from "node:sqlite";
import {openFixtureExecutionStore} from "./fixture-execution-store.mjs";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const temp=mkdtempSync(join(tmpdir(),"nivedge-confirmed-execution-fixture-"));
try{
 const compilation=spawnSync(process.execPath,[resolve("node_modules/typescript/bin/tsc"),"src/modules/brokers/fixture-execution-rehearsal.ts","src/modules/brokers/durable-fixture-execution-rehearsal.ts","src/domain/execution-controls.ts","src/domain/execution-pretrade.ts","src/domain/provider-execution-readiness.ts","src/domain/provider-order-compatibility.ts","--target","ES2022","--module","commonjs","--rootDir","src","--outDir",temp,"--skipLibCheck","--ignoreConfig"],{encoding:"utf8",timeout:60000});
 if(compilation.error)throw compilation.error;
 assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
 const require=createRequire(import.meta.url);
 const domain=name=>require(join(temp,"domain",name+".js"));
 const execution=domain("execution"),executionControls=domain("execution-controls"),pretrade=domain("execution-pretrade"),providerReadiness=domain("provider-execution-readiness"),providerCompatibility=domain("provider-order-compatibility");
 const {createFixtureExecutionRehearsal:create,createMemoryFixtureExecutionStore}=require(join(temp,"modules/brokers/fixture-execution-rehearsal.js"));
 const {createDurableFixtureExecutionRehearsal:createDurable}=require(join(temp,"modules/brokers/durable-fixture-execution-rehearsal.js"));
  const order = {
    instrument: {
      market: "NSE",
      symbol: "TESTFIXTURE",
      instrumentId: "NSE_EQ|FIXTURE",
      brokerInstrumentId: "NSE_EQ|FIXTURE"
    },
    side: "buy",
    quantity: 10,
    orderType: "limit",
    productType: "delivery",
    validity: "day",
    limitPrice: 1500
  };

  const draft = execution.createExecutionIntent({
    id: "fixture-intent-001",
    userId: "fixture-user-001",
    brokerConnectionId: "fixture-broker-001",
    opportunityVersionId: "fixture-opp-v1",
    orderDraft: order,
    createdAt: "2026-09-28T10:00:00+05:30",
    expiresAt: "2026-09-28T10:15:00+05:30"
  });
  const reviewed = execution.prepareExecutionIntentForConfirmation(
    draft,
    "2026-09-28T10:01:00+05:30"
  );
  const confirmed = execution.confirmExecutionIntent(reviewed, {
    id: "fixture-confirmation-001",
    userId: "fixture-user-001",
    orderDraftVersion: 1,
    confirmedAt: "2026-09-28T10:02:00+05:30",
    confirmationNonceHash: "nonce-hash"
  });
  const consumed = execution.consumeExecutionConfirmationForSubmission(
    confirmed.intent,
    confirmed.confirmation,
    "2026-09-28T10:03:00+05:30"
  );

  function createSafetyPermits(evaluatedAt = "2026-09-28T10:04:30+05:30") {
    const controls = {
      global: {
        scope: "global",
        enabled: true,
        controlReference: "global-live-execution-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      provider: {
        scope: "provider",
        providerCode: "upstox",
        enabled: true,
        controlReference: "provider-upstox-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      accountConnection: {
        scope: "account_connection",
        brokerConnectionId: "fixture-broker-001",
        enabled: true,
        controlReference: "account-fixture-broker-001-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      },
      opportunity: {
        scope: "opportunity",
        opportunityVersionId: "fixture-opp-v1",
        enabled: true,
        controlReference: "opportunity-fixture-opp-v1-v1",
        checkedAt: "2026-09-28T10:04:20+05:30"
      }
    };

    const controlPermit =
      executionControls.requireExecutionControlsForLiveSubmission({
        intent: consumed.intent,
        providerCode: "upstox",
        controls,
        evaluatedAt
      });

    const preTradePermit = pretrade.requirePreTradeSafetyForLiveSubmission({
      intent: consumed.intent,
      opportunity: {
        opportunityId: "opp",
        versionId: "fixture-opp-v1",
        versionNumber: 1,
        status: "published",
        expertProfileId: "expert-001",
        instrument: order.instrument,
        direction: "long",
        executionMode: "live",
        publishedAt: "2026-09-28T09:45:00+05:30",
        validUntil: "2026-09-28T10:10:00+05:30"
      },
      brokerConnection: {
        id: "fixture-broker-001",
        brokerCode: "upstox",
        status: "active",
        capabilities: ["order_place", "market_quotes", "margin_estimate"],
        lastSuccessfulSyncAt: "2026-09-28T10:04:20+05:30",
        requiresReauthorization: false
      },
      providerCode: "upstox",
      marketReference: {
        instrument: order.instrument,
        price: 1500,
        observedAt: "2026-09-28T10:04:20+05:30",
        marketState: "open",
        sourceReference: "quote:upstox:TESTFIXTURE:100420"
      },
      riskAcknowledgement: {
        executionIntentId: "fixture-intent-001",
        userId: "fixture-user-001",
        orderDraftVersion: 1,
        acknowledgedAt: "2026-09-28T10:04:10+05:30",
        acknowledgementReference: "risk-ack:fixture-intent-001:v1",
        disclosureVersionReference: "risk-disclosure:2026-09-v3"
      },
      marginEstimate: {
        brokerConnectionId: "fixture-broker-001",
        requiredAmount: 12000,
        availableAmount: 50000,
        observedAt: "2026-09-28T10:04:20+05:30",
        sourceReference: "margin:upstox:fixture-broker-001:100420"
      },
      policy: {
        policyReference: "pretrade-policy:v1",
        maxBrokerConnectionSyncAgeSeconds: 30,
        maxMarketReferenceAgeSeconds: 30,
        maxMarginEvidenceAgeSeconds: 30,
        maxQuantity: 1000,
        maxEstimatedNotional: 1000000,
        maxOrderPriceDeviationBps: 500,
        allowedMarketStates: ["open"],
        marginEvidenceRequirement: "required"
      },
      evaluatedAt
    });

    const providerReadinessPermit =
      providerReadiness.requireProviderExecutionReadinessForLiveSubmission({
        requirements: {
          providerCode: "upstox",
          policyReference: "broker-provider-policy:upstox:2026-09-30",
          serverCredentialRequired: true,
          staticIpRequiredForOrderMutation: true
        },
        environment: {
          providerCode: "upstox",
          checkedAt: evaluatedAt,
          evidenceReference: "provider-env:upstox:dispatch",
          liveAccessApproved: true,
          serverCredentialConfigured: true,
          outboundStaticIp: "203.0.113.10",
          registeredStaticIps: ["203.0.113.10", "203.0.113.11"],
          staticIpEvidenceReference: "provider-static-ip:upstox:fixture-user-001"
        },
        evaluatedAt
      });

    const providerCompatibilityPermit =
      providerCompatibility.requireProviderOrderCompatibilityForLiveSubmission({
        intent: consumed.intent,
        providerCode: "upstox",
        policy: {
          providerCode: "upstox",
          policyReference: "broker-order-compatibility:upstox:2026-09-30",
          providerInstrumentReferenceRequired: true,
          providerMarketCodeRequired: false,
          marketCodes: {},
          orderTypeCodes: {
            market: "MARKET",
            limit: "LIMIT",
            stop_market: "SL-M",
            stop_limit: "SL"
          },
          validityCodes: {
            day: "DAY",
            ioc: "IOC"
          },
          productCodesByMarket: {
            delivery: { NSE: "D" },
            intraday: { NSE: "I" }
          },
          liveEnabledOrderTypes: ["limit", "stop_limit"]
        },
        instrumentEvidence: {
          providerCode: "upstox",
          canonicalInstrumentId: order.instrument.instrumentId,
          providerInstrumentReference: order.instrument.brokerInstrumentId,
          observedAt: "2026-09-28T10:03:50+05:30",
          validUntil: "2026-09-28T15:30:00+05:30",
          sourceReference: "provider-instrument-master:upstox:2026-09-30",
          quantityStep: 1,
          tickSize: 0.05,
          allowedProviderOrderTypeCodes: ["LIMIT", "SL"],
          allowedProviderProductCodes: ["D", "I"]
        },
        evaluatedAt
      });

    return {
      controlPermit,
      preTradePermit,
      providerReadinessPermit,
      providerCompatibilityPermit
    };
  }


 const owner=confirmed.intent.userId,id=confirmed.intent.id,dispatchAt="2026-09-28T10:04:30+05:30";
 const createState=()=>{const service=create();service.register(confirmed.intent,confirmed.confirmation);return service;};
 const service=createState();
 assert.throws(()=>service.register(confirmed.intent,confirmed.confirmation),TypeError);
 assert.equal(service.read("fixture-other",id),null);
 assert.throws(()=>service.dispatch("fixture-other",id,1,"fixture-attempt",consumed.confirmation.consumedAt,dispatchAt,createSafetyPermits()));
 assert.throws(()=>service.dispatch(owner,id,1,"fixture-attempt",consumed.confirmation.consumedAt,dispatchAt,{...createSafetyPermits(),controlPermit:null}));
 assert.equal(service.read(owner,id).dispatches,0);
 const dispatch=s=>s.dispatch(owner,id,1,"fixture-attempt",consumed.confirmation.consumedAt,dispatchAt,createSafetyPermits());
 const dispatched=dispatch(service);
 assert.equal(dispatched.intent.status,"submitting");assert.equal(dispatched.attempt.status,"dispatched");assert.equal(dispatched.dispatches,1);
 assert.throws(()=>dispatch(service));
 assert.throws(()=>service.dispatch(owner,id,2,"fixture-attempt-2",consumed.confirmation.consumedAt,dispatchAt,createSafetyPermits()));
 assert.throws(()=>service.observe("fixture-other",id,2,"2026-09-28T10:05:00+05:30","timeout"));
 // A lost response/restart recovery reads the reserved attempt, never dispatches again.
 const unknown=service.observe(owner,id,2,"2026-09-28T10:05:00+05:30","timeout");
 assert.equal(unknown.intent.status,"unknown_reconciling");
 assert.equal(unknown.attempt.idempotencyReference,dispatched.attempt.idempotencyReference);
 assert.equal(unknown.dispatches,1);
 assert.throws(()=>service.observe(owner,id,2,"2026-09-28T10:05:00+05:30","acknowledged"));
 const missing=service.reconcile(owner,id,3,"2026-09-28T10:06:00+05:30","missing");
 assert.equal(missing.intent.status,"unknown_reconciling");
 const conflict=service.reconcile(owner,id,4,"2026-09-28T10:07:00+05:30","conflict");
 assert.equal(conflict.intent.status,"unknown_reconciling");
 assert.equal(conflict.attempt.lastConflictCandidateProviderOrderIds.length,2);
 const filled=service.reconcile(owner,id,5,"2026-09-28T10:08:00+05:30","filled");
 assert.equal(filled.intent.status,"filled");assert.equal(filled.dispatches,1);
 assert.throws(()=>service.reconcile(owner,id,6,"2026-09-28T10:09:00+05:30","filled"));
 for(const [fixtureOutcome,expected] of [["partial","partially_filled"],["cancelled","cancelled"]]){
   const s=createState();dispatch(s);s.observe(owner,id,2,"2026-09-28T10:05:00+05:30","timeout");
   assert.equal(s.reconcile(owner,id,3,"2026-09-28T10:06:00+05:30",fixtureOutcome).intent.status,expected);
 }
 const ack=createState();dispatch(ack);
 assert.equal(ack.observe(owner,id,2,"2026-09-28T10:05:00+05:30","acknowledged").intent.status,"broker_acknowledged");
 assert.throws(()=>create().register({...confirmed.intent,id:"real-intent"},confirmed.confirmation),TypeError);
 assert.throws(()=>create().register(reviewed,confirmed.confirmation),TypeError);
 const copy=service.read(owner,id);copy.intent.status="draft";assert.equal(service.read(owner,id).intent.status,"filled");
 // Persist only synthetic inputs. Start a new Node process for every step,
 // including two competing reservations. The database, not a JS map, wins.
 const databasePath=join(temp,"fixture-execution.sqlite");
 writeFileSync(join(temp,"fixture-input.json"),JSON.stringify({intent:confirmed.intent,confirmation:confirmed.confirmation,permits:createSafetyPermits(),consumedAt:consumed.confirmation.consumedAt,dispatchAt}),{mode:0o600});
 const processStep=(operation,dbPath=databasePath)=>new Promise((ok,fail)=>{
   const child=spawn(process.execPath,[resolve("scripts/fixture-execution-process.mjs"),dbPath,operation],{stdio:["ignore","pipe","pipe"]});
   let stdout="",stderr="";
   const timer=setTimeout(()=>{child.kill();fail(Error("Fixture child exceeded deadline."));},20000);
   child.stdout.on("data",chunk=>stdout+=chunk);
   child.stderr.on("data",chunk=>stderr+=chunk);
   child.on("error",e=>{clearTimeout(timer);fail(e);});
   child.on("close",(code,signal)=>{clearTimeout(timer);if(operation==="crash-after-reserve"&&signal==="SIGKILL"&&!stdout.trim())ok("crashed");else if(code!==0)fail(Error("Fixture child failed: "+stderr.slice(0,4000)));else ok(stdout.trim());});
 });
 assert.equal(await processStep("register"),"registered");
 assert.deepEqual((await Promise.all([processStep("dispatch"),processStep("dispatch")])).sort(),["conflict","reserved"]);
 assert.equal(await processStep("recover"),"recovered");
 assert.equal(await processStep("reconcile"),"reconciled");
 const stored=openFixtureExecutionStore(databasePath);
 try{
   const final=stored.read(owner,id);
   assert.equal(final.intent.status,"filled");assert.equal(final.dispatches,1);assert.equal(final.revision,4);
   assert.equal(stored.read("fixture-other",id),null);
   assert.equal(stored.compareAndSwap(2,{...final,revision:3}),false);
   assert.equal(stored.compareAndSwap(4,{...final,intent:{...final.intent,userId:"fixture-other"},confirmation:{...final.confirmation,userId:"fixture-other"},revision:5}),false);
 }finally{stored.close();}
 // Fresh disposable database: crash before an acknowledgement can be returned.
 const crashDir=mkdtempSync(join(tmpdir(),"nivedge-confirmed-execution-fixture-"));
 const restoreDir=mkdtempSync(join(tmpdir(),"nivedge-confirmed-execution-fixture-"));
 try{
   for(const dir of [crashDir,restoreDir]){
     cpSync(join(temp,"modules"),join(dir,"modules"),{recursive:true});
     cpSync(join(temp,"domain"),join(dir,"domain"),{recursive:true});
     cpSync(join(temp,"fixture-input.json"),join(dir,"fixture-input.json"));
   }
   const crashed=join(crashDir,"fixture-execution.sqlite"),restored=join(restoreDir,"fixture-execution.sqlite");
   assert.equal(await processStep("register",crashed),"registered");
   assert.equal(await processStep("crash-after-reserve",crashed),"crashed");
   const live=openFixtureExecutionStore(crashed);
   let reserved;
   try{reserved=live.read(owner,id);assert.equal(reserved.dispatches,1);assert.equal(reserved.revision,2);}
   finally{live.close();}
   // SQLite online backup API makes a consistent logical snapshot, including WAL.
   const source=new DatabaseSync(crashed,{readOnly:true});
   try{await backup(source,restored);}finally{source.close();}
   const integrity=new DatabaseSync(restored,{readOnly:true});
   try{assert.equal(integrity.prepare("PRAGMA integrity_check").get().integrity_check,"ok");}
   finally{integrity.close();}
   const recovered=openFixtureExecutionStore(restored);
   try{assert.deepEqual(recovered.read(owner,id),reserved);assert.equal(recovered.read("fixture-other",id),null);}
   finally{recovered.close();}
   assert.equal(await processStep("dispatch",restored),"conflict");
   assert.equal(await processStep("recover",restored),"recovered");
   assert.equal(await processStep("reconcile",restored),"reconciled");
   const finalStore=openFixtureExecutionStore(restored);
   try{assert.equal(finalStore.read(owner,id).intent.status,"filled");assert.equal(finalStore.read(owner,id).dispatches,1);}
   finally{finalStore.close();}
 }finally{rmSync(crashDir,{recursive:true,force:true});rmSync(restoreDir,{recursive:true,force:true});}
 console.log("Durable fixture process restart, concurrent reservation, abrupt post-commit crash, online backup/restore and owner/revision isolation passed.");
 const memory=createMemoryFixtureExecutionStore();
 const asyncStore={read:async(...args)=>memory.read(...args),compareAndSwap:async(...args)=>memory.compareAndSwap(...args)};
 const durable=createDurable(asyncStore);
 assert.equal((await durable.register(confirmed.intent,confirmed.confirmation)).revision,1);
 const results=await Promise.allSettled([1,2].map(()=>createDurable(asyncStore).dispatch(owner,id,1,"fixture-attempt",consumed.confirmation.consumedAt,dispatchAt,createSafetyPermits())));
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
 assert.equal((await durable.read(owner,id)).dispatches,1);
 assert.equal((await durable.observe(owner,id,2,"2026-09-28T10:05:00+05:30","timeout")).intent.status,"unknown_reconciling");
 assert.equal((await durable.reconcile(owner,id,3,"2026-09-28T10:06:00+05:30","filled")).intent.status,"filled");
 if(process.env.NEXT_PUBLIC_APP_ENV==="nivedge-product-rehearsal"){
   const {runPostgresFixtureExecution}=await import("./product-rehearsal/test-postgres-fixture-execution.mjs");
   await runPostgresFixtureExecution({create:createDurable,confirmed,permits:createSafetyPermits,consumedAt:consumed.confirmation.consumedAt,dispatchAt});
 }
 console.log("Offline confirmed execution rehearsal passed: explicit confirmation, permits, exact reservation, acknowledgement vs fill, unknown, missing, conflict, partial/cancelled, recovery, owner isolation and no duplicate dispatch.");
}finally{rmSync(temp,{recursive:true,force:true});}
