import type { ExecutionMode } from "./evidence";
import type { CanonicalInstrumentRef } from "./broker";

export type OpportunityStatus =
  | "draft"
  | "compliance_review"
  | "published"
  | "withdrawn"
  | "expired"
  | "suspended";

export type OpportunityDirection = "long" | "short" | "neutral";

export interface OpportunityVersionRef {
  opportunityId: string;
  versionId: string;
  versionNumber: number;
  status: OpportunityStatus;
  expertProfileId: string;
  instrument: CanonicalInstrumentRef;
  direction: OpportunityDirection;
  executionMode: ExecutionMode;
  publishedAt?: string;
  validUntil?: string;
}
