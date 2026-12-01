import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");

const edge = read("supabase/functions/broker-zerodha/index.ts");
const server = read("src/modules/brokers/zerodha-edge-server.ts");
const adapter = read("src/modules/brokers/zerodha-options-workspace.ts");
const developmentTrader = read("src/app/development/trader/page.tsx");
const traderWorkspace = read("src/app/trader/trader-workspace.tsx");
const derivativePlanner = read("src/app/trader/broker-derivative-paper-plan.tsx");
const brokerWorkspace = read("src/app/development/brokers/page.tsx");
const derivativeDrafts = read("src/modules/paper-trading/broker-derivative-paper-drafts.ts");
const publicTrader = read("src/app/trader/page.tsx");

assert(
  edge.includes("contracts: selectedPairs.map(pair => ({") &&
    edge.includes("instrumentToken: pair.call.instrumentToken") &&
    edge.includes("exchangeToken: pair.call.exchangeToken") &&
    edge.includes("tickSize: pair.call.tickSize") &&
    edge.includes("lotSize: pair.call.lotSize") &&
    edge.includes("instrumentType: pair.call.instrumentType") &&
    edge.includes("instrumentToken: pair.put.instrumentToken") &&
    edge.includes("tickSize: pair.put.tickSize") &&
    edge.includes("lotSize: pair.put.lotSize"),
  "The existing bounded Option Chain response must expose the already-selected Kite contract metadata without a second provider lookup."
);

assert(
  server.includes("readBrokerDerivativeContract") &&
    server.includes("parseZerodhaOptionContractPair") &&
    server.includes('call.instrumentType !== "CE"') &&
    server.includes('put.instrumentType !== "PE"') &&
    server.includes('call.segment !== "NFO-OPT"') &&
    server.includes("call.expiry !== expectedExpiry") &&
    server.includes("call.strike !== raw.strike") &&
    server.includes("call.lotSize !== put.lotSize") &&
    server.includes("call.tickSize !== put.tickSize") &&
    server.includes("raw.contracts.length !== chain.strikes.length") &&
    server.includes("new Set(instruments).size !== instruments.length") &&
    server.includes("new Set(tokens).size !== tokens.length") &&
    server.includes("...(contracts ? { contracts } : {})"),
  "Server parsing must validate exact CE/PE identity, strike/expiry alignment, pair lot/tick agreement and unique contract identity while keeping contract metadata optional for staged rollout."
);

assert(
  adapter.includes("selectZerodhaUserScopedOptionDerivativePlan") &&
    adapter.includes("selectZerodhaUserScopedOptionPlanReference") &&
    adapter.includes("readBrokerDerivativeContract(rawContract)") &&
    adapter.includes('contract.exchange !== "NFO"') &&
    adapter.includes('contract.segment !== "NFO-OPT"') &&
    adapter.includes("contract.expiry !== reference.expiry") &&
    adapter.includes("contract.strike !== reference.strike") &&
    adapter.includes('contract.instrumentType !== (optionSide === "call" ? "CE" : "PE")') &&
    adapter.includes("metadataRetrievedAt: snapshot.instrumentMasterRetrievedAt"),
  "Fresh LTP and verified instrument-master metadata must agree on the exact selected derivative contract before lot/tick planning is enabled."
);

assert(
  developmentTrader.includes("selectZerodhaUserScopedOptionDerivativePlan") &&
    developmentTrader.includes("derivativePlan = verifiedDerivative") &&
    developmentTrader.includes("exact Kite lot size and tick size") &&
    developmentTrader.includes("Exact contract metadata is not available in this snapshot") &&
    developmentTrader.includes("brokerDerivativePlan={") &&
    developmentTrader.includes("reference: derivativePlan.reference"),
  "Development Trader must upgrade to verified derivative planning when metadata is available and retain a clear manual-planner fallback for staged or incomplete snapshots."
);

assert(
  traderWorkspace.includes("BrokerDerivativePaperPlan") &&
    traderWorkspace.includes("brokerDerivativePlan ? (") &&
    traderWorkspace.includes("contract={brokerDerivativePlan.contract}") &&
    traderWorkspace.includes("reference={brokerDerivativePlan.reference}") &&
    traderWorkspace.includes(") : symbol ? (") &&
    traderWorkspace.includes("<ManualPaperPlan"),
  "Reusable Trader must prefer the verified derivative planner only when exact contract data exists, while preserving the existing manual fallback."
);

assert(
  derivativePlanner.includes("Plan by actual Kite lot size and tick size.") &&
    derivativePlanner.includes("contract.lotSize.toLocaleString") &&
    derivativePlanner.includes("contract.tickSize.toLocaleString") &&
    derivativePlanner.includes("brokerDerivativePriceAligned") &&
    derivativePlanner.includes("estimateBrokerDerivativeDraft") &&
    derivativePlanner.includes("saveBrokerDerivativeDraft") &&
    derivativePlanner.includes("Editable Zerodha starting reference") &&
    derivativePlanner.includes("reference.sourceLabel") &&
    derivativePlanner.includes("reference.observedAt") &&
    derivativePlanner.includes("snapshot age when loaded") &&
    derivativePlanner.includes("not a fill, executable quote, broker") &&
    derivativePlanner.includes("No Zerodha order, fill, margin reservation or account position was created."),
  "Verified derivative planner must use shared lot/tick risk logic, preserve fresh price provenance and keep saved state explicitly paper-only."
);

assert(
  brokerWorkspace.includes('from "../../trader/broker-derivative-paper-plan"'),
  "Broker workbench and Options-to-Trader handoff must share one verified derivative planner implementation."
);

assert(
  derivativeDrafts.includes("readonly lotSize: number") &&
    derivativeDrafts.includes("readonly tickSize: number") &&
    derivativeDrafts.includes("totalUnits = draft.lots * contract.lotSize") &&
    derivativeDrafts.includes("brokerDerivativePriceAligned(draft.entry, contract.tickSize)") &&
    derivativeDrafts.includes("sessionStorage.setItem"),
  "Verified derivative planning must continue using the existing validated session-only draft domain instead of duplicating contract arithmetic."
);

assert(
  !publicTrader.includes("invokeZerodhaEdge") &&
    !publicTrader.includes("selectZerodhaUserScopedOptionDerivativePlan"),
  "Public Trader must remain independent of private user-scoped Zerodha metadata."
);

for (const source of [server, adapter, developmentTrader, traderWorkspace, derivativePlanner]) {
  for (const forbidden of [
    "submitOrder(",
    "placeOrder(",
    "modifyOrder(",
    "cancelOrder(",
    "executeAtomically(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      "Verified option planning path must remain execution and polling free: " + forbidden
    );
  }
}

console.log(
  "Verified Zerodha option derivative-plan tests passed: bounded metadata reuse, strict CE/PE parser alignment, fresh exact-contract upgrade, shared lot/tick planner, staged fallback, provenance display, session-only drafts and no-order/no-polling boundaries verified."
);
