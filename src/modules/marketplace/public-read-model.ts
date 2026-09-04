import { InMemoryEvidencePassportRepository } from "@/modules/evidence/in-memory-repository";
import { InMemoryExpertDirectoryRepository } from "@/modules/experts/in-memory-repository";
import { InMemoryPublishedOpportunityRepository } from "@/modules/opportunities/in-memory-repository";
import { MarketplaceReadModel } from "./read-model";

/**
 * Controlled product-preview composition. All repositories are empty by default.
 * Production adapters will replace these only after persistent schema/RLS gates pass.
 */
export function createPublicMarketplaceReadModel(): MarketplaceReadModel {
  return new MarketplaceReadModel(
    new InMemoryExpertDirectoryRepository(),
    new InMemoryPublishedOpportunityRepository(),
    new InMemoryEvidencePassportRepository()
  );
}
