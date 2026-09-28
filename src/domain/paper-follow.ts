import type { CanonicalOrderDraft } from "./execution";
import { requireIso8601Timestamp, requireNonEmptyText } from "./validation";

export type PaperFollowStatus =
  | "draft"
  | "awaiting_market_data"
  | "active"
  | "completed"
  | "cancelled"
  | "expired";

/** One user-selected paper follow of one immutable published opportunity version. */
export interface PaperFollowRequest {
  id: string;
  userId: string;
  opportunityVersionId: string;
  status: PaperFollowStatus;
  orderDraft: CanonicalOrderDraft;
  createdAt: string;
  expiresAt: string;
}

/**
 * A paper fill is a simulation artifact. It is invalid without an explicit
 * market-data source reference and versioned methodology. It is never broker evidence.
 */
export interface PaperFillEvidence {
  paperFollowRequestId: string;
  executionMode: "paper";
  methodologyVersion: string;
  marketDataSourceReference: string;
  referenceTimestamp: string;
  simulatedFillTimestamp: string;
  simulatedFillPrice: number;
  quantity: number;
  assumptions: readonly string[];
}

export function createPaperFillEvidence(input: PaperFillEvidence): PaperFillEvidence {
  if (input.executionMode !== "paper") {
    throw new TypeError("Paper fill evidence must use executionMode=paper.");
  }

  if (!Number.isFinite(input.simulatedFillPrice) || input.simulatedFillPrice <= 0) {
    throw new TypeError("simulatedFillPrice must be a finite number greater than zero.");
  }

  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new TypeError("quantity must be a finite number greater than zero.");
  }

  return {
    ...input,
    methodologyVersion: requireNonEmptyText(input.methodologyVersion, "methodologyVersion"),
    marketDataSourceReference: requireNonEmptyText(
      input.marketDataSourceReference,
      "marketDataSourceReference"
    ),
    referenceTimestamp: requireIso8601Timestamp(
      input.referenceTimestamp,
      "referenceTimestamp"
    ),
    simulatedFillTimestamp: requireIso8601Timestamp(
      input.simulatedFillTimestamp,
      "simulatedFillTimestamp"
    )
  };
}
