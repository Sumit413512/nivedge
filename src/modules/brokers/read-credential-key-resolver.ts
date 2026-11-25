import type { KeyResolver } from "./private-read-credential-store";

const version=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
type KeyPolicy={readonly activeVersion:string;readonly decryptVersions:readonly string[]};
export type LoadEphemeralKeyMaterial=(keyVersion:string)=>Promise<Uint8Array<ArrayBuffer>|null>;

/** Development server-only key resolver boundary. Loader must retrieve exactly
 * one version from an approved secret store and return a fresh, disposable
 * 32-byte buffer, never a browser value or a repository/database secret.
 * No default loader, plaintext export, fallback version or long-lived cache.
 * This is not itself a hosted KMS implementation or authorization to store tokens.
 */
export function createBrokerReadKeyResolver(policy:()=>Promise<KeyPolicy>,load:LoadEphemeralKeyMaterial):KeyResolver{
  async function permitted(keyVersion:string,usage:"encrypt"|"decrypt"){
    const p=await policy();
    if(!p||typeof p.activeVersion!=="string"||!version.test(p.activeVersion)||
      !Array.isArray(p.decryptVersions)||p.decryptVersions.length>16||
      p.decryptVersions.some(v=>typeof v!=="string"||!version.test(v))||
      new Set(p.decryptVersions).size!==p.decryptVersions.length)return false;
    return usage==="encrypt"?keyVersion===p.activeVersion:
      keyVersion===p.activeVersion||p.decryptVersions.includes(keyVersion);
  }
  return async(keyVersion,usage)=>{
    if(typeof keyVersion!=="string"||!version.test(keyVersion)||(usage!=="encrypt"&&usage!=="decrypt"))return null;
    let material:Uint8Array<ArrayBuffer>|null=null;
    try{
      if(!await permitted(keyVersion,usage))return null;
      material=await load(keyVersion);
      if(!(material instanceof Uint8Array)||material.byteLength!==32)return null;
      const key=await crypto.subtle.importKey("raw",material,{name:"AES-GCM"},false,[usage]);
      // Recheck rotation/revocation during secret retrieval and import.
      if(!await permitted(keyVersion,usage))return null;
      return key;
    }catch{return null;}
    finally{if(material instanceof Uint8Array)material.fill(0);}
  };
}
