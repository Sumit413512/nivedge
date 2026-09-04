import type { OpportunityVersionRef } from "@/domain/opportunity";

export interface PublishedOpportunityRepository {
  listPublished(): Promise<readonly OpportunityVersionRef[]>;
  findPublishedVersionById(versionId: string): Promise<OpportunityVersionRef | null>;
}
