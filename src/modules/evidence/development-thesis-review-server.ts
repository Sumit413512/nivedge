import "server-only";
import type { PublicationProvenance } from "./development-publication-provenance";
import { evaluateThesis } from "./thesis-review";

/** The current reviewed publication schema has no structured assumptions or
 * entitled evidence feed. Do not derive facts from free text or invent inputs.
 * The approved account route must supply provenance from its own RLS read. */
export function reviewDevelopmentPublication(provenance: PublicationProvenance, asOf: string) {
  return evaluateThesis({
    publicationId: provenance.publicationId,
    contentSha256: provenance.contentSha256,
    publishedAt: provenance.publishedAt,
    asOf,
    assumptions: [],
    observations: []
  });
}
