import type { Metadata } from "next";

import { readBrokerWorkflowInstrument } from "@/modules/brokers/workflow-context";
import { readExpiry, readOptionSide, readUnderlying } from "@/modules/options/instrument-context";
import { readPlanningDefaultQuantity } from "@/modules/planning/preference-query-defaults";
import { TraderWorkspace } from "./trader-workspace";
import { readTraderWorkspaceOpportunities } from "@/modules/trader/workspace-read-model";

export const metadata: Metadata = {
  title: "Trader Workspace",
  description:
    "Evidence-first NIVEDGE workspace for inspecting published trade setups, paper-trade planning and auditable decision context."
};

export default async function TraderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, opportunities] = await Promise.all([searchParams, readTraderWorkspaceOpportunities()]);
  const brokerInstrument = readBrokerWorkflowInstrument(params.broker);
  const symbol = brokerInstrument ? undefined : readUnderlying(params.symbol);
  const expiry = symbol ? readExpiry(params.expiry) : undefined;
  const strikeValue = typeof params.strike === "string" && /^[0-9]{1,12}(?:\.[0-9]{1,4})?$/.test(params.strike) ? Number(params.strike) : 0;
  const strike = expiry && strikeValue > 0 ? strikeValue : undefined;
  const optionSide = strike ? readOptionSide(params.option) : undefined;
  const planningDefaultQuantity = readPlanningDefaultQuantity(params.quantity);
  const matching = brokerInstrument
    ? opportunities.filter(item => item.symbol.toUpperCase() === brokerInstrument.symbol && item.market.toUpperCase() === brokerInstrument.exchange)
    : symbol
      ? opportunities.filter(item => item.symbol.toUpperCase() === symbol)
      : opportunities;
  const published = typeof params.idea === "string"
    ? matching.find(item => item.versionId === params.idea)?.versionId
    : undefined;

  return (
    <main id="main-content">
      <TraderWorkspace key={JSON.stringify([brokerInstrument?.instrument, symbol, expiry, strike, optionSide, published, planningDefaultQuantity])} opportunities={matching} brokerInstrument={brokerInstrument} symbol={symbol} expiry={expiry} strike={strike} optionSide={optionSide} initialIdea={published} planningDefaultQuantity={planningDefaultQuantity} />
    </main>
  );
}
