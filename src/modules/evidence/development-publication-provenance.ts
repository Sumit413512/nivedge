import { requireIso8601Timestamp } from "../../domain/validation";
import type { ComparisonPublication } from "../opportunities/development-comparison";

export const publicationEvidenceVersion = "development-publication-provenance-v1";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EvidencePublication extends ComparisonPublication {
  expert_application_id: string;
}
export interface PublicationProvenance {
  readonly methodologyVersion: typeof publicationEvidenceVersion;
  readonly publicationId: string;
  readonly publishedAt: string;
  readonly contentSha256: string;
  readonly source: "reviewed_development_publication";
  readonly brokerEvidence: "unavailable";
  readonly regulatoryPerformanceVerification: "unavailable";
  readonly performanceCoverage: null;
}

/** Fingerprints only the reviewed projection, not a person's identity or a broker track record. */
export async function createPublicationProvenance(row: EvidencePublication): Promise<PublicationProvenance> {
  if (!uuid.test(row.id) || !uuid.test(row.expert_application_id)) throw new TypeError("Invalid publication identity.");
  const publishedAt = requireIso8601Timestamp(row.published_at,"published_at");
  const fields = [row.author_name,row.title,row.symbol,row.thesis,row.risks];
  if (fields.some(value=>typeof value!=="string"||!value.trim())) throw new TypeError("Invalid publication content.");
  if (!(row.paper_market===null&&row.paper_direction===null) &&
      !((row.paper_market==="NSE"||row.paper_market==="BSE")&&(row.paper_direction==="long"||row.paper_direction==="short"))) throw new TypeError("Invalid reviewed setup.");
  // Explicit tuple order is part of this version. Do not normalize away timestamp precision or text.
  const bytes = new TextEncoder().encode(JSON.stringify([publicationEvidenceVersion,row.id.toLowerCase(),
    row.expert_application_id.toLowerCase(),publishedAt,...fields,row.paper_market,row.paper_direction]));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(byte=>byte.toString(16).padStart(2,"0")).join("");
  return {methodologyVersion:publicationEvidenceVersion,publicationId:row.id,publishedAt,contentSha256:digest,
    source:"reviewed_development_publication",brokerEvidence:"unavailable",regulatoryPerformanceVerification:"unavailable",performanceCoverage:null};
}

export interface DevelopmentAuthorSummary {
  readonly authorId: string;
  readonly name: string;
  readonly latestPublicationAt: string;
  readonly visiblePublicationCount: number;
  readonly instruments: readonly string[];
  readonly latestPublicationId: string;
}

/** Only the bounded visible publication window. Never infer total history, returns or verified identity. */
export function summarizeVisibleAuthors(rows: readonly EvidencePublication[]): readonly DevelopmentAuthorSummary[] {
  if (rows.length > 100) throw new RangeError("Visible publication window exceeds capacity.");
  const seen = new Set<string>();
  const authors = new Map<string, {name:string; latestPublicationAt:string; latestPublicationId:string; count:number; symbols:Set<string>}>();
  for (const row of rows) {
    if (!uuid.test(row.id)||!uuid.test(row.expert_application_id)||seen.has(row.id.toLowerCase())||
      typeof row.author_name!=="string"||!row.author_name.trim()||typeof row.symbol!=="string"||!row.symbol.trim()) throw new TypeError("Invalid visible publication window.");
    const publishedAt = requireIso8601Timestamp(row.published_at,"published_at");
    seen.add(row.id.toLowerCase());
    const id = row.expert_application_id.toLowerCase();
    const prior = authors.get(id);
    if (!prior) {
      authors.set(id,{name:row.author_name,latestPublicationAt:publishedAt,latestPublicationId:row.id,count:1,symbols:new Set([row.symbol])});
    } else {
      prior.count++;
      prior.symbols.add(row.symbol);
      const currentMs=Date.parse(publishedAt),priorMs=Date.parse(prior.latestPublicationAt);
      if (currentMs>priorMs || (currentMs===priorMs && row.id>prior.latestPublicationId)) {
        prior.name=row.author_name; prior.latestPublicationAt=publishedAt; prior.latestPublicationId=row.id;
      }
    }
  }
  return Array.from(authors,([authorId,a])=>({authorId,name:a.name,latestPublicationAt:a.latestPublicationAt,
    latestPublicationId:a.latestPublicationId,visiblePublicationCount:a.count,instruments:[...a.symbols].sort()}))
    .sort((a,b)=>Date.parse(b.latestPublicationAt)-Date.parse(a.latestPublicationAt)||a.authorId.localeCompare(b.authorId));
}
