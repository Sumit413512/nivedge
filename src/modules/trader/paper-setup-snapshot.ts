import {
  createPaperSetupSnapshot,
  type PaperSetupSnapshot
} from "@/domain/paper-setup-snapshot";
import type {
  TraderWorkspaceOpportunityProjection
} from "./workspace-read-model";

/**
 * Captures the exact trader-facing setup context at the moment a paper plan is
 * saved. This is a pure projection: it reads no provider, repository or clock.
 * The caller supplies capturedAt explicitly so retries remain deterministic.
 */
export function createPaperSetupSnapshotFromTraderOpportunity(
  opportunity: TraderWorkspaceOpportunityProjection,
  capturedAt: string
): PaperSetupSnapshot {
  if (opportunity.direction === "neutral") {
    throw new TypeError(
      "Neutral trade ideas cannot create a paper setup snapshot."
    );
  }

  return createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v1",
    opportunityId: opportunity.opportunityId,
    opportunityVersionId: opportunity.versionId,
    opportunityVersionNumber: opportunity.versionNumber,
    instrument: {
      market: opportunity.market,
      symbol: opportunity.symbol,
      instrumentId: opportunity.instrumentId,
      ...(opportunity.brokerInstrumentId === undefined
        ? {}
        : {
            brokerInstrumentId:
              opportunity.brokerInstrumentId
          })
    },
    direction: opportunity.direction,
    executionMode: opportunity.executionMode,
    ...(opportunity.publishedAt === undefined
      ? {}
      : { publishedAt: opportunity.publishedAt }),
    ...(opportunity.validUntil === undefined
      ? {}
      : { validUntil: opportunity.validUntil }),
    source: {
      expertProfileId: opportunity.expert.id,
      displayName: opportunity.expert.displayName,
      organizationName:
        opportunity.expert.organizationName,
      legalName: opportunity.expert.legalName,
      registrationType:
        opportunity.expert.registrationType,
      registrationNumber:
        opportunity.expert.registrationNumber,
      registrationStatus:
        opportunity.expert.registrationStatus,
      publicationPermission:
        opportunity.expert.publicationPermission,
      ...(opportunity.expert.sourceLabel === undefined
        ? {}
        : { sourceLabel: opportunity.expert.sourceLabel })
    },
    ...(opportunity.evidence === null
      ? {}
      : {
          evidence: {
            evidenceId: opportunity.evidence.id,
            evidencedRecords:
              opportunity.evidence.evidencedRecords,
            eligibleRecords:
              opportunity.evidence.eligibleRecords,
            coverageRatio:
              opportunity.evidence.coverageRatio,
            ...(opportunity.evidence.methodologyVersion ===
            undefined
              ? {}
              : {
                  methodologyVersion:
                    opportunity.evidence.methodologyVersion
                }),
            ...(opportunity.evidence.calculatedAt === undefined
              ? {}
              : {
                  calculatedAt:
                    opportunity.evidence.calculatedAt
                })
          }
        }),
    capturedAt
  });
}
