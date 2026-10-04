import type { EvidencePassport } from "@/domain/evidence";
import type { OpportunityVersionRef } from "@/domain/opportunity";
import type { PublicExpertSummary } from "@/modules/experts/repository";
import {
  createPublicMarketplaceReadModel
} from "@/modules/marketplace/public-read-model";

export interface TraderWorkspaceEvidenceProjection {
  readonly id: string;
  readonly executionMode: EvidencePassport["executionMode"];
  readonly highestVerificationLayer: EvidencePassport["highestVerificationLayer"];
  readonly layers: readonly EvidencePassport["layers"][number][];
  readonly evidencedRecords: number;
  readonly eligibleRecords: number;
  readonly coverageRatio: number;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly methodologyVersion?: string;
  readonly calculatedAt?: string;
}

export interface TraderWorkspaceOpportunityProjection {
  readonly opportunityId: string;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly symbol: string;
  readonly market: OpportunityVersionRef["instrument"]["market"];
  readonly instrumentId: string;
  readonly brokerInstrumentId?: string;
  readonly direction: OpportunityVersionRef["direction"];
  readonly executionMode: OpportunityVersionRef["executionMode"];
  readonly publishedAt?: string;
  readonly validUntil?: string;
  readonly expert: {
    readonly id: string;
    readonly publicSlug: string;
    readonly displayName: string;
    readonly organizationName: string;
    readonly legalName: string;
    readonly registrationType: PublicExpertSummary["regulatoryIdentity"]["registrationType"];
    readonly registrationNumber: string;
    readonly registrationStatus: PublicExpertSummary["regulatoryIdentity"]["status"];
    readonly registrationValidFrom?: string;
    readonly registrationValidUntil?: string;
    readonly registrationLastVerifiedAt?: string;
    readonly publicationPermission: PublicExpertSummary["publicationPermission"];
    readonly sourceLabel?: string;
  };
  readonly evidence: TraderWorkspaceEvidenceProjection | null;
}

function projectEvidence(
  evidence: EvidencePassport | null
): TraderWorkspaceEvidenceProjection | null {
  if (!evidence) return null;

  return {
    id: evidence.id,
    executionMode: evidence.executionMode,
    highestVerificationLayer: evidence.highestVerificationLayer,
    layers: [...evidence.layers],
    evidencedRecords: evidence.coverage.evidencedRecords,
    eligibleRecords: evidence.coverage.eligibleRecords,
    coverageRatio: evidence.coverage.coverageRatio,
    windowStart: evidence.coverage.windowStart,
    windowEnd: evidence.coverage.windowEnd,
    methodologyVersion: evidence.methodologyVersion,
    calculatedAt: evidence.calculatedAt
  };
}

/**
 * Trader-facing projection only.
 *
 * This composition deliberately resolves only published opportunities that
 * also retain an eligible public expert identity. It never fabricates price,
 * P&L, expert-performance, broker, market-session or signal-level evidence.
 */
export async function readTraderWorkspaceOpportunities(): Promise<
  readonly TraderWorkspaceOpportunityProjection[]
> {
  const readModel = createPublicMarketplaceReadModel();
  const cards = await readModel.listOpportunities();

  const details = await Promise.all(
    cards.map(({ opportunity }) =>
      readModel.findOpportunityVersion(opportunity.versionId)
    )
  );

  return details
    .filter((detail) => detail !== null)
    .map(({ opportunity, expert, evidence }) => ({
      opportunityId: opportunity.opportunityId,
      versionId: opportunity.versionId,
      versionNumber: opportunity.versionNumber,
      symbol: opportunity.instrument.symbol,
      market: opportunity.instrument.market,
      instrumentId: opportunity.instrument.instrumentId,
      brokerInstrumentId:
        opportunity.instrument.brokerInstrumentId,
      direction: opportunity.direction,
      executionMode: opportunity.executionMode,
      publishedAt: opportunity.publishedAt,
      validUntil: opportunity.validUntil,
      expert: {
        id: expert.id,
        publicSlug: expert.publicSlug,
        displayName: expert.displayName,
        organizationName: expert.organizationName,
        legalName: expert.regulatoryIdentity.legalName,
        registrationType:
          expert.regulatoryIdentity.registrationType,
        registrationNumber:
          expert.regulatoryIdentity.registrationNumber,
        registrationStatus:
          expert.regulatoryIdentity.status,
        registrationValidFrom:
          expert.regulatoryIdentity.validFrom,
        registrationValidUntil:
          expert.regulatoryIdentity.validUntil,
        registrationLastVerifiedAt:
          expert.regulatoryIdentity.lastVerifiedAt,
        publicationPermission:
          expert.publicationPermission,
        sourceLabel: expert.sourceLabel
      },
      evidence: projectEvidence(evidence)
    }));
}
