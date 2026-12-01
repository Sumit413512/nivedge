import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");

const drafts = read("src/app/paper-trades/session-drafts.tsx");
const styles = read("src/app/paper-trades/session-drafts.module.css");
const developmentTrader = read("src/app/development/trader/page.tsx");
const developmentOptions = read("src/app/development/options/page.tsx");
const evidence = read("src/modules/paper-trading/manual-draft-reference-evidence.ts");

assert(
  drafts.includes('instrumentHref("/trader", symbol, draft.expiry, "#paper-trade", draft.strike, draft.optionSide)') &&
    drafts.includes("Reopen {symbol} draft"),
  "The standard Paper Trades reopen action must remain on public /trader with exact contract identity."
);

assert(
  drafts.includes('"/development/trader"') &&
    drafts.includes('"#paper-trade"') &&
    drafts.includes("Refresh broker reference") &&
    drafts.includes('"/development/options"') &&
    drafts.includes("Review development Option Chain"),
  "A saved broker-reference sidecar must expose explicit development-only refresh and Option Chain review actions."
);

assert(
  drafts.includes("referenceEvidence ? (") &&
    drafts.includes("Snapshot age at load") &&
    drafts.includes("Attached to draft") &&
    drafts.includes("referenceEvidence.reference.ageMs") &&
    drafts.includes("referenceEvidence.attachedAt") &&
    drafts.includes("this saved value is never treated as current"),
  "Refresh navigation must appear only with compatible saved evidence and clearly distinguish historical evidence from a fresh request."
);

for (const forbidden of [
  "params.price",
  "params.source",
  "params.observedAt",
  "price=",
  "sourceLabel=",
  "observedAt=",
  "policyReference="
]) {
  assert(
    !drafts.includes(forbidden),
    "Paper Trades must never carry broker price/provenance as refresh URL state: " + forbidden
  );
}

assert(
  developmentTrader.includes("getApprovedDevelopmentAccount") &&
    developmentTrader.includes("verifiedDevelopmentAccessToken") &&
    developmentTrader.includes('invokeZerodhaEdge(') &&
    developmentTrader.includes('"option-chain"') &&
    developmentTrader.includes("readZerodhaUserScopedOptionsWorkspace") &&
    developmentTrader.includes("freshTotp") &&
    !developmentTrader.includes("params.price") &&
    !developmentTrader.includes("params.source") &&
    !developmentTrader.includes("params.observedAt"),
  "Development Trader refresh must re-read the exact broker contract server-side behind approved-development and fresh-auth boundaries."
);

assert(
  developmentOptions.includes("getApprovedDevelopmentAccount") &&
    developmentOptions.includes("verifiedDevelopmentAccessToken") &&
    developmentOptions.includes('invokeZerodhaEdge(') &&
    developmentOptions.includes('"option-chain"'),
  "Development Option Chain review must remain a protected broker-data route rather than a public market-data claim."
);

assert(
  evidence.includes("readManualDraftReferenceEvidence") &&
    evidence.includes("evidenceMatchesDraft") &&
    evidence.includes("optionPaperPlanQuantityAligned") &&
    evidence.includes("optionPaperPlanPriceAligned"),
  "Refresh actions must depend on evidence that still matches the exact saved draft and verified lot/tick constraints."
);

assert(
  styles.includes(".referenceEvidenceActions") &&
    styles.includes(".referenceEvidenceActions a") &&
    styles.includes("grid-template-columns: 1fr"),
  "Broker-reference refresh actions must have responsive Paper Trades styling."
);

for (const source of [drafts, developmentTrader]) {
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
      "Reference refresh navigation must remain execution/polling free: " + forbidden
    );
  }
}

console.log(
  "Zerodha option reference refresh navigation tests passed: public reopen preserved, development-only exact-contract refresh/review links, no broker price/provenance URL state, protected server-side re-read and no-order/no-polling boundaries verified."
);
