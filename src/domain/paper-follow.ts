import type { CanonicalOrderDraft } from "./execution";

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

function requireText(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new TypeError(`${name} is required.`);
  return normalized;
}

export function createPaperFillEvidence(input: PaperFillEvidence): PaperFillEvidence {
  if (input.executionMode !== "paper") throw new TypeError("Paper fill evidence must use executionMode=paper.");
  if (!(input.simulatedFillPrice > 0)) throw new TypeError("simulatedFillPrice must be greater than zero.");
  if (!(input.quantity > 0)) throw new TypeError("quantity must be greater than zero.");

  return {
    ...input,
    methodologyVersion: requireText(input.methodologyVersion, "methodologyVersion"),
    marketDataSourceReference: requireText(input.marketDataSourceReference, "marketDataSourceReference"),
    referenceTimestamp: requireText(input.referenceTimestamp, "referenceTimestamp"),
    simulatedFillTimestamp: requireText(input.simulatedFillTimestamp, "simulatedFillTimestamp")
  };
}
