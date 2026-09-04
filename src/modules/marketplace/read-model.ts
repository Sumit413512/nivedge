import type { EvidencePassport } from "@/domain/evidence";
import type { OpportunityVersionRef } from "@/domain/opportunity";
import type { ExpertDirectoryRepository, PublicExpertSummary } from "@/modules/experts/repository";
import type { EvidencePassportRepository } from "@/modules/evidence/repository";
import type { PublishedOpportunityRepository } from "@/modules/opportunities/repository";

export interface MarketplaceOpportunityCard {
  opportunity: OpportunityVersionRef;
  evidence: EvidencePassport | null;
}

export interface MarketplaceExpertCard {
  expert: PublicExpertSummary;
  evidence: readonly EvidencePassport[];
}

/**
 * Read-only composition service. It does not rank, score, verify, publish, or
 * execute anything; those decisions belong to their respective domain modules.
 */
export class MarketplaceReadModel {
  constructor(
    private readonly experts: ExpertDirectoryRepository,
    private readonly opportunities: PublishedOpportunityRepository,
    private readonly evidence: EvidencePassportRepository
  ) {}

  async listExperts(): Promise<readonly MarketplaceExpertCard[]> {
    const experts = await this.experts.listApprovedPublicExperts();
    return Promise.all(
      experts.map(async (expert) => ({
        expert,
        evidence: await this.evidence.findForExpertProfile(expert.id)
      }))
    );
  }

  async listOpportunities(): Promise<readonly MarketplaceOpportunityCard[]> {
    const opportunities = await this.opportunities.listPublished();
    return Promise.all(
      opportunities.map(async (opportunity) => ({
        opportunity,
        evidence: await this.evidence.findForOpportunityVersion(opportunity.versionId)
      }))
    );
  }
}
