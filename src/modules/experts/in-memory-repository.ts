import type { ExpertDirectoryRepository, PublicExpertSummary } from "./repository";

/**
 * Deterministic Gate-4 repository for tests/prototypes only.
 * It starts empty and cannot fabricate expert identities or performance.
 */
export class InMemoryExpertDirectoryRepository implements ExpertDirectoryRepository {
  constructor(private readonly experts: readonly PublicExpertSummary[] = []) {}

  async listApprovedPublicExperts(): Promise<readonly PublicExpertSummary[]> {
    return [...this.experts];
  }

  async findApprovedPublicExpertById(id: string): Promise<PublicExpertSummary | null> {
    return this.experts.find((expert) => expert.id === id) ?? null;
  }
}
