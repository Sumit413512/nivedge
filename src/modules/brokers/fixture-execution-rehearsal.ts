import { consumeExecutionConfirmationForSubmission, type ExecutionIntent, type ExecutionConfirmation } from "../../domain/execution";
import { createExecutionSubmissionAttempt, markExecutionSubmissionAttemptDispatched, createExecutionSubmissionCommand, applyExecutionSubmissionOutcome, type ExecutionSubmissionAttempt } from "../../domain/execution-submission";
import { createProviderSubmissionTransportPlan } from "./submission-transport-plan";
import { normalizeProviderSubmissionObservation } from "./submission-normalizer";
import { prepareProviderReconciliationCycle, applyProviderReconciliationCycleObservation } from "./reconciliation-cycle";

type Permits = Parameters<typeof markExecutionSubmissionAttemptDispatched> extends [unknown,unknown,unknown,infer C,infer P,infer R,infer B] ? {controlPermit:C;preTradePermit:P;providerReadinessPermit:R;providerCompatibilityPermit:B}:never;
export type FixtureExecutionRecord={readonly intent:ExecutionIntent;readonly confirmation:ExecutionConfirmation;readonly attempt?:ExecutionSubmissionAttempt;readonly revision:number;readonly dispatches:number};
export const fixtureExecutionId=(value:string)=>typeof value==="string"&&/^fixture-[A-Za-z0-9_-]{1,80}$/.test(value);
const credentialBinding=(s:FixtureExecutionRecord)=>({providerCode:"upstox" as const,brokerConnectionId:s.intent.brokerConnectionId,credentialBundleReference:"fixture-only-not-a-credential"});
const venueId="fixture-venue-order-1";

/**
 * Offline, in-memory integration rehearsal for confirmed order state transitions.
 * All identifiers must be fixture IDs. No HTTP, callback endpoint, database,
 * provider credential or live order permission exists here. The local venue
 * only emits fixed synthetic observations, never authoritative broker evidence.
 * A real runtime needs a separate durable atomic reservation, provider approval,
 * actual fresh permits, transport and recovery acceptance.
 */
export interface FixtureExecutionStore {
  read(owner:string,id:string):FixtureExecutionRecord|null;
  /** Atomic insert, or exact owner/revision compare-and-swap. Never overwrite
   * a different owner or treat a lost receipt as proof that a write failed. */
  compareAndSwap(expectedRevision:number,next:FixtureExecutionRecord):boolean;
}
export function createMemoryFixtureExecutionStore():FixtureExecutionStore{
  const states=new Map<string,FixtureExecutionRecord>();
  return {
    read(owner,id){const s=states.get(id);return s&&s.intent.userId===owner?structuredClone(s):null;},
    compareAndSwap(expectedRevision,next){
      const previous=states.get(next.intent.id);
      if(expectedRevision===0?previous!==undefined:!previous||previous.intent.userId!==next.intent.userId||previous.revision!==expectedRevision)return false;
      if(next.revision!==expectedRevision+1)return false;
      states.set(next.intent.id,structuredClone(next));return true;
    }
  };
}
/** The injected store must be trusted and fixture-only. It is not a broker
 * execution store. There is never an external dispatch in this service. */
export function createFixtureExecutionRehearsal(store:FixtureExecutionStore=createMemoryFixtureExecutionStore()){
  function current(owner:string,id:string,revision:number):FixtureExecutionRecord {
    const s=store.read(owner,id);
    if(!s||s.intent.id!==id||s.intent.userId!==owner||s.revision!==revision)throw new Error("Fixture execution unavailable or revision conflict.");
    return structuredClone(s);
  }
  function write(s:FixtureExecutionRecord){
    if(!store.compareAndSwap(s.revision-1,structuredClone(s)))throw new Error("Fixture execution revision conflict.");
    return structuredClone(s);
  }
  return {
    register(intent:ExecutionIntent,confirmation:ExecutionConfirmation){
      if(![intent.id,intent.userId,intent.brokerConnectionId,intent.opportunityVersionId,confirmation.id].every(fixtureExecutionId)||
        intent.status!=="confirmed"||confirmation.intentId!==intent.id||confirmation.userId!==intent.userId||
        confirmation.orderDraftVersion!==intent.orderDraftVersion||confirmation.consumedAt!==undefined||store.read(intent.userId,intent.id)!==null)
        throw new TypeError("A new, exact, confirmed fixture intent is required.");
      return write({intent,confirmation,revision:1,dispatches:0});
    },
    read(owner:string,id:string){
      const s=store.read(owner,id);return s&&s.intent.id===id&&s.intent.userId===owner?structuredClone(s):null;
    },
    dispatch(owner:string,id:string,revision:number,attemptId:string,consumedAt:string,dispatchedAt:string,permits:Permits){
      const s=current(owner,id,revision);
      if(!fixtureExecutionId(attemptId)||s.dispatches!==0||s.attempt)throw new TypeError("Fixture dispatch already reserved or invalid.");
      const consumed=consumeExecutionConfirmationForSubmission(s.intent,s.confirmation,consumedAt);
      const prepared=createExecutionSubmissionAttempt(consumed.intent,consumed.confirmation,attemptId);
      const attempt=markExecutionSubmissionAttemptDispatched(consumed.intent,prepared,dispatchedAt,
        permits.controlPermit,permits.preTradePermit,permits.providerReadinessPermit,permits.providerCompatibilityPermit);
      const command=createExecutionSubmissionCommand(consumed.intent,attempt);
      // Exercise the reviewed transport encoder, but never execute or expose its plan.
      const plan=createProviderSubmissionTransportPlan({command,encodingContext:{providerCode:"upstox"},credentialBinding:credentialBinding(s)});
      if(plan.automaticRetryAllowed!==false||plan.providerCode!=="upstox")throw new TypeError("Unsafe fixture plan.");
      return write({intent:consumed.intent,confirmation:consumed.confirmation,attempt,revision:s.revision+1,dispatches:1});
    },
    observe(owner:string,id:string,revision:number,observedAt:string,result:"acknowledged"|"timeout"){
      const s=current(owner,id,revision);
      if(!s.attempt||s.dispatches!==1||s.attempt.status!=="dispatched")throw new TypeError("No dispatched fixture attempt.");
      if(result!=="timeout"&&result!=="acknowledged")throw new TypeError("Unsupported fixture observation.");
      const observation=result==="timeout"
        ? normalizeProviderSubmissionObservation({providerCode:"upstox",observedAt,transportState:"transport_unknown"})
        : normalizeProviderSubmissionObservation({providerCode:"upstox",observedAt,transportState:"response_received",httpStatus:200,body:{status:"success",data:{order_ids:[venueId]}}});
      const next=applyExecutionSubmissionOutcome(s.intent,s.attempt,observation);
      return write({...s,...next,revision:s.revision+1});
    },
    reconcile(owner:string,id:string,revision:number,checkedAt:string,result:"missing"|"filled"|"partial"|"cancelled"|"conflict"){
      const s=current(owner,id,revision);
      if(!s.attempt||s.intent.status!=="unknown_reconciling")throw new TypeError("Fixture is not awaiting reconciliation.");
      if(!["missing","filled","partial","cancelled","conflict"].includes(result))throw new TypeError("Unsupported fixture reconciliation.");
      const binding=credentialBinding(s);
      const prepared=prepareProviderReconciliationCycle({intent:s.intent,attempt:s.attempt,credentialBinding:binding});
      if(prepared.disposition!=="prepared")throw new TypeError("Fixture reconciliation unavailable.");
      const quantity=s.intent.orderDraft.quantity;
      if(result==="partial"&&quantity<2)throw new TypeError("Partial fixture requires at least two units.");
      const row={order_id:venueId,tag:prepared.cycle.reconciliation.providerCorrelationReference,
        status:result==="filled"?"complete":result==="cancelled"?"cancelled":"open",quantity,
        filled_quantity:result==="filled"?quantity:result==="partial"?quantity-1:0};
      const rows=result==="missing"?[]:result==="conflict"?[row,{...row,order_id:"fixture-venue-order-2"}]:[row];
      const applied=applyProviderReconciliationCycleObservation({intent:s.intent,attempt:s.attempt,credentialBinding:binding,cycle:prepared.cycle,
        observation:{providerCode:"upstox",checkedAt,transportState:"response_received",httpStatus:200,body:{status:"success",data:rows}}});
      return write({...s,...applied.result,revision:s.revision+1});
    }
  };
}
