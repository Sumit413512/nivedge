import type { OpportunityVersionRef } from "../../domain/opportunity";
import { indianOptionsUnderlyings } from "../../domain/options-market-data";

type ResearchOpportunity = Pick<OpportunityVersionRef, "versionId" | "direction" | "instrument">;

export function researchPaperPlanHref(opportunity: ResearchOpportunity): string | null {
  if (opportunity.direction === "neutral") return null;
  const query = new URLSearchParams();
  if ((indianOptionsUnderlyings as readonly string[]).includes(opportunity.instrument.symbol)) {
    query.set("symbol", opportunity.instrument.symbol);
  }
  query.set("idea", opportunity.versionId);
  return `/trader?${query.toString()}#paper-trade`;
}
