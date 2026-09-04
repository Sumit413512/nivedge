import type { EvidencePassport } from "@/domain/evidence";
import type { EvidencePassportRepository } from "./repository";

export interface EvidenceFixtureRecord {
  opportunityVersionId?: string;
  expertProfileId?: string;
  passport: EvidencePassport;
}

/**
 * Non-production evidence repository. Callers must provide explicitly labelled
 * fixture records; no evidence or verification state is synthesized here.
 */
export class InMemoryEvidencePassportRepository implements EvidencePassportRepository {
  constructor(private readonly records: readonly EvidenceFixtureRecord[] = []) {}

  async findForOpportunityVersion(opportunityVersionId: string): Promise<EvidencePassport | null> {
    return this.records.find((record) => record.opportunityVersionId === opportunityVersionId)?.passport ?? null;
  }

  async findForExpertProfile(expertProfileId: string): Promise<readonly EvidencePassport[]> {
    return this.records
      .filter((record) => record.expertProfileId === expertProfileId)
      .map((record) => record.passport);
  }
}
