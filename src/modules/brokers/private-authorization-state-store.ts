import type { BrokerAuthorizationStateRecord, BrokerAuthorizationStateStore } from "./authorization-state";
import { validBrokerProvider } from "./authorization-state";

export interface PrivateBrokerStateDatabase {
  readonly projectRef:string;
  query(statement:string,parameters:readonly string[]):Promise<readonly Record<string,unknown>[]>;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function scope(value:{digest:string;userId:string;sessionId:string;providerCode:string}):string[]{
  if(typeof value.digest!=="string"||!/^[0-9a-f]{64}$/.test(value.digest)||
    ![value.userId,value.sessionId].every(v=>typeof v==="string"&&uuid.test(v))||!validBrokerProvider(value.providerCode))
    throw new TypeError("Invalid state store scope.");
  return [value.digest,value.userId,value.sessionId,value.providerCode];
}
function ms(value:unknown):number {
  if(typeof value==="string"&&/^\d{1,16}$/.test(value))value=Number(value);
  if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)throw new TypeError("Invalid state timestamp.");
  return value;
}
const issue="select private.issue_broker_authorization_state($1::text,$2::uuid,$3::uuid,$4::text,$5::bigint,$6::bigint) as issued";
const consume="select * from private.consume_broker_authorization_state($1::text,$2::uuid,$3::uuid,$4::text,$5::bigint)";

export const privateBrokerStateStatements=Object.freeze({issue,consume});

/** Development-only adapter to an unpromoted SQL draft. Not mounted or usable
 * against the deployed schema until independent promotion approval.
 */
export function createPrivateBrokerStateStore(database:PrivateBrokerStateDatabase):BrokerAuthorizationStateStore {
  if(database.projectRef!=="pnnnujpxugsuiqmcatcz")throw new Error("Dedicated NIVEDGE development database required.");
  return {
    async insert(record){
      const args=scope(record);
      const issued=ms(record.issuedAtMs),expires=ms(record.expiresAtMs);
      if(expires-issued!==300000)throw new TypeError("Invalid state expiry.");
      const rows=await database.query(issue,[...args,String(issued),String(expires)]);
      if(!Array.isArray(rows)||rows.length!==1||typeof rows[0]?.issued!=="boolean")throw new Error("Unconfirmed state insert.");
      return rows[0].issued;
    },
    async consume(expected){
      const args=scope(expected),now=ms(expected.nowMs);
      const rows=await database.query(consume,[...args,String(now)]);
      if(!Array.isArray(rows)||rows.length>1)throw new Error("Unconfirmed state consume.");
      if(!rows.length)return null;
      const row=rows[0];
      if(row?.digest!==args[0]||row.userId!==args[1]||row.sessionId!==args[2]||row.providerCode!==args[3]||!validBrokerProvider(row.providerCode))throw new Error("Mismatched state consume receipt.");
      const issuedAtMs=ms(row.issuedAtMs),expiresAtMs=ms(row.expiresAtMs);
      if(expiresAtMs-issuedAtMs!==300000||issuedAtMs>now||expiresAtMs<=now)throw new Error("Invalid state consume receipt.");
      const record:BrokerAuthorizationStateRecord={digest:args[0],userId:args[1],sessionId:args[2],providerCode:row.providerCode,issuedAtMs,expiresAtMs};
      return record;
    }
  };
}
