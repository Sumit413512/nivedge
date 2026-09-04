import type { OpportunityVersionRef } from "@/domain/opportunity";
import type { PublishedOpportunityRepository } from "./repository";

/** Empty-by-default Gate-4 repository. Production data must come from durable approved sources. */
export class InMemoryPublishedOpportunityRepository implements PublishedOpportunityRepository {
  constructor(private readonly versions: readonly OpportunityVersionRef[] = []) {}

  async listPublished(): Promise<readonly OpportunityVersionRef[]> {
    return this.versions.filter((version) => version.status === "published");
  }

  async findPublishedVersionById(versionId: string): Promise<OpportunityVersionRef | null> {
    const version = this.versions.find((candidate) => candidate.versionId === versionId);
    return version?.status === "published" ? version : null;
  }
}
