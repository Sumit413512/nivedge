import type { EvidencePassport } from "@/domain/evidence";

export interface EvidencePassportRepository {
  findForOpportunityVersion(opportunityVersionId: string): Promise<EvidencePassport | null>;
  findForExpertProfile(expertProfileId: string): Promise<readonly EvidencePassport[]>;
}
