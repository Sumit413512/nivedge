import type { ExpertDirectoryRepository, PublicExpertSummary } from "./repository";

function isPubliclyEligible(expert: PublicExpertSummary): boolean {
  return (
    expert.publicationPermission === "enabled" &&
    (expert.regulatoryIdentity.status === "active" || expert.regulatoryIdentity.status === "expiring")
  );
}

/**
 * Deterministic Gate-4 repository for tests/prototypes only.
 * It starts empty and cannot fabricate expert identities or performance.
 */
export class InMemoryExpertDirectoryRepository implements ExpertDirectoryRepository {
  constructor(private readonly experts: readonly PublicExpertSummary[] = []) {}

  async listApprovedPublicExperts(): Promise<readonly PublicExpertSummary[]> {
    return this.experts.filter(isPubliclyEligible);
  }

  async findApprovedPublicExpertById(id: string): Promise<PublicExpertSummary | null> {
    const expert = this.experts.find((candidate) => candidate.id === id);
    return expert && isPubliclyEligible(expert) ? expert : null;
  }

  async findApprovedPublicExpertBySlug(slug: string): Promise<PublicExpertSummary | null> {
    const expert = this.experts.find((candidate) => candidate.publicSlug === slug);
    return expert && isPubliclyEligible(expert) ? expert : null;
  }
}
