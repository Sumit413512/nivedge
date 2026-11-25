import { createPublicationProvenance, type EvidencePublication } from "./development-publication-provenance";

export const publicationManifestVersion="development-publication-manifest-v1";

/** The exact already-authorized reviewed projection, not raw drafts, private
 * reviewer notes, account information, registration details or broker records.
 * SHA-256 proves reproducibility against the supplied snapshot, not independent
 * authenticity, completeness, identity, returns, or regulatory verification. */
export async function createPublicationManifest(row:EvidencePublication){
  const snapshot:EvidencePublication={
    id:row.id,expert_application_id:row.expert_application_id,author_name:row.author_name,
    title:row.title,symbol:row.symbol,thesis:row.thesis,risks:row.risks,published_at:row.published_at,
    paper_market:row.paper_market,paper_direction:row.paper_direction,
  };
  const provenance=await createPublicationProvenance(snapshot);
  return {manifestVersion:publicationManifestVersion,sourceScope:"reviewed_development_publication" as const,
    independentlyAuthenticated:false as const,publicPerformanceAllowed:false as const,snapshot,provenance};
}

function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new TypeError("Invalid publication manifest.");
  const object=value as Record<string,unknown>;
  if(Object.keys(object).length!==keys.length||keys.some(key=>!Object.hasOwn(object,key)))throw new TypeError("Unexpected publication manifest fields.");
  return object;
}
/** Verify a bounded export locally; never treat a hash as an authenticity claim. */
export async function verifyPublicationManifest(input:unknown){
  try{
    const top=exact(input,["manifestVersion","sourceScope","independentlyAuthenticated","publicPerformanceAllowed","snapshot","provenance"]);
    if(top.manifestVersion!==publicationManifestVersion||top.sourceScope!=="reviewed_development_publication"||
      top.independentlyAuthenticated!==false||top.publicPerformanceAllowed!==false)return false;
    const row=exact(top.snapshot,["id","expert_application_id","author_name","title","symbol","thesis","risks","published_at","paper_market","paper_direction"]);
    if(!["id","expert_application_id","author_name","title","symbol","thesis","risks","published_at"].every(k=>typeof row[k]==="string"))return false;
    if(new TextEncoder().encode(JSON.stringify(row)).length>32768)return false;
    const generated=await createPublicationManifest(row as unknown as EvidencePublication);
    const p=exact(top.provenance,Object.keys(generated.provenance));
    return Object.entries(generated.provenance).every(([k,v])=>p[k]===v);
  }catch{return false;}
}
