import type { EvidencePassport, ExecutionMode } from "@/domain/evidence";
import type { EvidenceTagKind } from "@/components/evidence";

export function evidenceTagKindFor(passport: EvidencePassport | null, fallbackMode: ExecutionMode): EvidenceTagKind {
  if (fallbackMode === "paper") return "paper";
  if (fallbackMode === "simulation" || fallbackMode === "backtest") return "simulation";
  if (!passport) return "insufficient";
  if (passport.layers.includes("regulatory_performance_verified")) return "regulatory";
  if (passport.layers.includes("broker_execution_reconciled")) return "broker";
  return "insufficient";
}
