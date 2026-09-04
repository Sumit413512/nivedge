export const verificationLayers = [
  "source_provenance",
  "broker_execution_reconciled",
  "nivedge_analytics_computed",
  "regulatory_performance_verified"
] as const;

export type VerificationLayer = (typeof verificationLayers)[number];

export const executionModes = ["live", "paper", "simulation", "backtest"] as const;
export type ExecutionMode = (typeof executionModes)[number];

export type EvidenceSourceType =
  | "broker_order"
  | "broker_trade"
  | "broker_fill"
  | "market_data"
  | "research_artifact"
  | "paper_engine"
  | "simulation_engine"
  | "external_verifier";

export interface EvidenceCoverage {
  eligibleRecords: number;
  evidencedRecords: number;
  coverageRatio: number;
  windowStart: string;
  windowEnd: string;
}

export interface EvidencePassport {
  id: string;
  executionMode: ExecutionMode;
  highestVerificationLayer: VerificationLayer;
  layers: readonly VerificationLayer[];
  coverage: EvidenceCoverage;
  methodologyVersion?: string;
  externalVerificationReference?: string;
  calculatedAt?: string;
}
