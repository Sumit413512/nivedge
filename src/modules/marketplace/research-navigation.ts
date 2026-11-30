import type { OpportunityVersionRef } from "../../domain/opportunity";
import { indianOptionsUnderlyings } from "../../domain/options-market-data";
import type { OptionSide } from "../options/instrument-context";

type ResearchOpportunity = Pick<OpportunityVersionRef, "versionId" | "direction" | "instrument">;

export interface ResearchInstrumentContext {
  readonly symbol?: string;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: OptionSide;
}

export function researchPaperPlanHref(opportunity: ResearchOpportunity, context?: ResearchInstrumentContext): string | null {
  if (opportunity.direction === "neutral") return null;
  const query = new URLSearchParams();
  if ((indianOptionsUnderlyings as readonly string[]).includes(opportunity.instrument.symbol)) {
    query.set("symbol", opportunity.instrument.symbol);
    if (context?.symbol === opportunity.instrument.symbol) {
      if (context.expiry) query.set("expiry", context.expiry);
      if (context.strike !== undefined) query.set("strike", String(context.strike));
      if (context.optionSide) query.set("option", context.optionSide);
    }
  }
  query.set("idea", opportunity.versionId);
  return `/trader?${query.toString()}#paper-trade`;
}
