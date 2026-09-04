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

export interface MarketplaceOpportunityDetail extends MarketplaceOpportunityCard {
  expert: PublicExpertSummary;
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

  async findExpertBySlug(slug: string): Promise<MarketplaceExpertCard | null> {
    const expert = await this.experts.findApprovedPublicExpertBySlug(slug);
    if (!expert) return null;
    return { expert, evidence: await this.evidence.findForExpertProfile(expert.id) };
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

  async findOpportunityVersion(versionId: string): Promise<MarketplaceOpportunityDetail | null> {
    const opportunity = await this.opportunities.findPublishedVersionById(versionId);
    if (!opportunity) return null;

    const expert = await this.experts.findApprovedPublicExpertById(opportunity.expertProfileId);
    if (!expert) return null;

    return {
      opportunity,
      expert,
      evidence: await this.evidence.findForOpportunityVersion(opportunity.versionId)
    };
  }
}
