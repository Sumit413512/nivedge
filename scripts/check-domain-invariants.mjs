import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function read(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

const evidence = read("src/domain/evidence.ts");
const execution = read("src/domain/execution.ts");
const submission = read("src/domain/execution-submission.ts");
const executionControls = read("src/domain/execution-controls.ts");
const preTrade = read("src/domain/execution-pretrade.ts");
const providerReadiness = read("src/domain/provider-execution-readiness.ts");
const providerCompatibility = read("src/domain/provider-order-compatibility.ts");
const broker = read("src/domain/broker.ts");
const opportunity = read("src/domain/opportunity.ts");
const paperFollow = read("src/domain/paper-follow.ts");
const paperTrading = read("src/domain/paper-trading.ts");
const paperTradeContext = read("src/domain/paper-trade-context.ts");
const paperTradingRepository = read("src/modules/paper-trading/repository.ts");
const paperTradingAggregate = read("src/modules/paper-trading/aggregate.ts");
const paperTradingInMemoryRepository = read("src/modules/paper-trading/in-memory-repository.ts");
const paperTradingService = read("src/modules/paper-trading/service.ts");
const paperTradingCommands = read("src/modules/paper-trading/commands.ts");
const paperFillDecision = read("src/modules/paper-trading/fill-decision.ts");
const paperEntryMarketEvaluation = read("src/modules/paper-trading/entry-market-evaluation.ts");
const paperOpenProposal = read("src/modules/paper-trading/open-proposal.ts");
const paperExitFillDecision = read("src/modules/paper-trading/exit-fill-decision.ts");
const paperExitMarketEvaluation = read("src/modules/paper-trading/exit-market-evaluation.ts");
const paperCloseProposal = read("src/modules/paper-trading/close-proposal.ts");
const paperExecutionFriction = read("src/modules/paper-trading/execution-friction.ts");
const paperAccounting = read("src/modules/paper-trading/accounting.ts");
const paperPortfolioReadModel = read("src/modules/paper-trading/portfolio-read-model.ts");
const marketData = read("src/domain/market-data.ts");
const marketDataProvider = read("src/modules/market-data/provider.ts");
const executionArchitecture = read("docs/04-architecture/10_EXECUTION_IDEMPOTENCY_RECONCILIATION_V0_1.md");
const productDefinition = read("docs/01-product/00_PRODUCT_DEFINITION_GATE.md");

for (const mode of ["live", "paper", "simulation", "backtest"]) {
  assert(evidence.includes(`"${mode}"`), `Evidence contract is missing execution mode: ${mode}`);
}

for (const layer of [
  "source_provenance",
  "broker_execution_reconciled",
  "nivedge_analytics_computed",
  "regulatory_performance_verified"
]) {
  assert(evidence.includes(`"${layer}"`), `Evidence contract is missing verification layer: ${layer}`);
}

assert(execution.includes('"unknown_reconciling"'), "Execution contract must retain unknown_reconciling as a durable state.");
assert(!execution.includes('"reconciliation_required"'), "Legacy reconciliation_required state must not drift back into the execution contract.");
assert(execution.includes("opportunityVersionId"), "Execution intent must bind to an exact opportunity version.");
assert(execution.includes("ExecutionConfirmation"), "Execution contract must retain explicit confirmation evidence.");
assert(execution.includes("createCanonicalOrderDraft"), "Execution domain must retain runtime canonical order validation.");
assert(execution.includes("createExecutionIntent"), "Execution domain must retain validated intent creation.");
assert(execution.includes("prepareExecutionIntentForConfirmation"), "Execution domain must retain explicit review preparation.");
assert(execution.includes("reviseExecutionIntentOrderDraft"), "Execution domain must invalidate review state when an order draft changes.");
assert(execution.includes("confirmExecutionIntent"), "Execution domain must retain exact user/intent/draft-version confirmation binding.");
assert(execution.includes("consumeExecutionConfirmationForSubmission"), "Execution confirmation must retain single-use submission consumption.");
assert(submission.includes("createExecutionSubmissionAttempt"), "Submission domain must retain durable attempt creation.");
assert(submission.includes("createExecutionSubmissionCommand"), "Broker commands must derive from a dispatched durable attempt.");
assert(submission.includes("LiveExecutionControlPermit"), "Dispatch must retain a live execution control permit.");
assert(submission.includes("PreTradeSafetyPermit"), "Dispatch must retain a pre-trade safety permit.");
assert(submission.includes("ProviderExecutionReadinessPermit"), "Dispatch must retain a provider execution readiness permit.");
assert(submission.includes("ProviderOrderCompatibilityPermit"), "Dispatch must retain a provider order compatibility permit.");
assert(submission.includes("liveControlReferences"), "Dispatched attempts must retain kill-control evidence.");
assert(submission.includes("preTradePolicyReference"), "Dispatched attempts must retain pre-trade policy evidence.");
assert(submission.includes("preTradeEvidenceReferences"), "Dispatched attempts must retain pre-trade source evidence.");
assert(submission.includes("preTradeBrokerConnectionLastSuccessfulSyncAt"), "Dispatched attempts must retain broker connection sync freshness evidence.");
assert(submission.includes("preTradeMaxBrokerConnectionSyncAgeSeconds"), "Dispatched attempts must retain the broker sync freshness policy bound.");
assert(submission.includes("providerReadinessPolicyReference"), "Dispatched attempts must retain provider readiness policy evidence.");
assert(submission.includes("providerReadinessEnvironmentEvidenceReference"), "Dispatched attempts must retain provider environment evidence.");
assert(submission.includes("providerReadinessStaticIpRequiredForOrderMutation"), "Dispatched attempts must retain provider static-IP requirement evidence.");
assert(submission.includes("providerInstrumentEvidenceReference"), "Dispatched attempts must retain provider instrument evidence provenance.");
assert(submission.includes("providerInstrumentEvidenceValidUntil"), "Dispatched attempts must retain provider instrument evidence validity.");
assert(submission.includes("providerQuantityStep"), "Dispatched attempts must retain provider quantity-step evidence.");
assert(submission.includes("providerTickSize"), "Dispatched attempts must retain provider tick-size evidence when applicable.");
assert(submission.includes("applyExecutionSubmissionOutcome"), "Submission outcomes must transition through the domain model.");
assert(submission.includes("createExecutionSubmissionReconciliationContext"), "Ambiguous submissions must retain reconciliation context.");
assert(submission.includes("applyExecutionSubmissionReconciliationOutcome"), "Reconciliation results must transition through the submission domain.");
assert(submission.includes("reconciledExecutionStatuses"), "Matched reconciliation must use an explicit normalized execution-status allowlist.");
assert(submission.includes("nivedge-submission-v1"), "Submission idempotency references must remain versioned and deterministic.");
assert(submission.includes('status: "dispatched"'), "Submission attempts must retain a one-way dispatched state.");
assert(/const\s+dispatchedWithinIntentWindow\s*=\s*requireWithinIntentWindow\(\s*intent,\s*dispatchedAt,\s*"dispatchedAt"/m.test(submission), "Dispatch must remain inside the execution intent validity window.");
assert(executionControls.includes("requireExecutionControlsForLiveSubmission"), "Live submission must retain executable kill-control enforcement.");
for (const scope of ["global", "provider", "account_connection", "opportunity"]) {
  assert(executionControls.includes(`"${scope}"`), `Execution kill controls are missing scope: ${scope}`);
}
assert(executionControls.includes("LiveExecutionDisabledError"), "Disabled execution controls must fail with a typed error.");
assert(preTrade.includes("evaluatePreTradeSafety"), "Pre-trade policy must retain executable evaluation.");
assert(preTrade.includes("requirePreTradeSafetyForLiveSubmission"), "Live submission must retain final pre-trade enforcement.");
assert(preTrade.includes("PreTradeBlockedError"), "Unsafe pre-trade decisions must fail with a typed error.");
assert(providerReadiness.includes("evaluateProviderExecutionReadiness"), "Provider readiness policy must retain executable evaluation.");
assert(providerReadiness.includes("requireProviderExecutionReadinessForLiveSubmission"), "Live submission must retain final provider readiness enforcement.");
assert(providerReadiness.includes("ProviderExecutionNotReadyError"), "Provider environment blockers must fail with a typed error.");
assert(providerCompatibility.includes("evaluateProviderOrderCompatibility"), "Provider compatibility must retain executable evaluation.");
assert(providerCompatibility.includes("requireProviderOrderCompatibilityForLiveSubmission"), "Live submission must retain provider compatibility enforcement.");
assert(providerCompatibility.includes("ProviderOrderIncompatibleError"), "Provider-incompatible orders must fail with a typed error.");
assert(providerCompatibility.includes("nivedge-provider-order-v2"), "Provider compatibility references must bind current instrument evidence.");
for (const code of ["provider_instrument_evidence_missing", "provider_instrument_evidence_expired", "provider_quantity_step_mismatch", "provider_tick_size_missing", "provider_limit_price_tick_mismatch", "provider_trigger_price_tick_mismatch", "provider_product_not_allowed_for_instrument", "provider_order_type_not_allowed_for_instrument"]) {
  assert(providerCompatibility.includes(`"${code}"`), `Provider compatibility is missing blocker code: ${code}`);
}
for (const code of ["live_access_not_approved", "server_credential_missing", "static_ip_evidence_missing", "outbound_static_ip_not_registered"]) {
  assert(providerReadiness.includes(`"${code}"`), `Provider readiness policy is missing blocker code: ${code}`);
}
for (const code of ["execution_intent_expired", "opportunity_expired", "broker_connection_sync_missing", "broker_connection_sync_stale", "order_place_capability_missing", "market_reference_stale", "quantity_limit_exceeded", "notional_limit_exceeded", "order_price_deviation_exceeded", "risk_acknowledgement_missing", "margin_evidence_missing", "insufficient_margin"]) {
  assert(preTrade.includes(`"${code}"`), `Pre-trade policy is missing blocker code: ${code}`);
}
assert(execution.includes("Number.isSafeInteger(input.quantity)"), "Canonical order quantity must fail closed on unsafe or fractional values.");
assert(execution.includes('case "market"'), "Canonical order validation must distinguish market-order pricing semantics.");
assert(execution.includes('case "stop_limit"'), "Canonical order validation must distinguish stop-limit pricing semantics.");
assert(broker.includes("createCanonicalInstrumentRef"), "Broker domain must retain canonical instrument runtime validation.");
assert(broker.includes("canonicalInstrumentMarkets"), "Canonical instrument market allowlist must remain explicit.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(execution), "Execution domain transitions must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(submission), "Submission domain transitions must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(executionControls), "Execution control policy must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(preTrade), "Pre-trade policy must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(providerReadiness), "Provider readiness policy must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(providerCompatibility), "Provider compatibility must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(paperFollow), "Paper-follow domain must not invent time, randomness or perform hidden network calls.");
assert(!/Date\.now|Math\.random|fetch\s*\(/.test(paperTrading), "Paper-trading domain must not invent time, randomness or perform hidden network calls.");
assert(!/fetch\s*\(|createClient\s*\(|supabase\.|submitOrder\s*\(/.test(paperTradingInMemoryRepository), "Paper repository test implementation must not activate database/provider behavior.");
assert(opportunity.includes("versionId") && opportunity.includes("versionNumber"), "Opportunity contract must remain explicitly versioned.");
assert(paperFollow.includes("createPaperFollowRequest"), "Paper follow must use validated request creation.");
assert(paperFollow.includes("preparePaperFollowForMarketData"), "Paper follow must explicitly enter a market-data waiting state before simulated fills.");
assert(paperFollow.includes("simulatedFillTimestamp cannot be earlier than referenceTimestamp"), "Paper fill chronology must fail closed.");
assert(paperFollow.includes("cancelPaperFollowRequest"), "Paper follow must expose an explicit pre-fill cancellation transition.");
assert(paperFollow.includes("expirePaperFollowRequest"), "Paper follow must expose an explicit at/after-cutoff expiry transition.");
assert(paperFollow.includes("cancelledAt must occur inside the paper follow request window"), "Paper cancellation must fail closed at or after the expiry cutoff.");
assert(paperFollow.includes("expiredAt cannot be earlier than the paper follow request expiresAt"), "Paper expiry must fail closed before the expiry cutoff.");
assert(
  paperTradeContext.includes("createPaperSetupSnapshot") &&
    paperTradeContext.includes("validatePaperTradeContextForRequest") &&
    paperTradeContext.includes("appendPaperJournalEntry"),
  "Paper trade context must bind an immutable setup snapshot plus append-only journal to the paper request."
);
for (const required of [
  "opportunityVersionId",
  "opportunityVersionNumber",
  "expertProfileId",
  "paperFollowRequestId",
  "sourceExecutionMode"
]) {
  assert(
    paperTradeContext.includes(required),
    `Paper setup snapshot is missing required provenance field: ${required}`
  );
}
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "compareAndSet(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "setTimeout(",
  "setInterval("
]) {
  assert(
    !paperTradeContext.includes(forbidden),
    `Paper setup/journal context must remain pure: ${forbidden}`
  );
}
assert(paperTrading.includes("createPaperTradePlan"), "Paper trading must centralize plan/risk calculations in the domain.");
assert(paperTrading.includes("openPaperPosition"), "Paper positions must open only through the domain.");
assert(paperTrading.includes("markPaperPosition"), "Paper position P&L must use a centralized mark function.");
assert(paperTrading.includes("closePaperPosition"), "Paper positions must close only through the domain.");
assert(paperTrading.includes("validatePaperPositionSnapshot"), "Persisted paper positions must be runtime-revalidated at the domain boundary.");
assert(paperTradingRepository.includes("compareAndSet"), "Paper persistence contract must expose compare-and-set semantics.");
assert(paperTradingRepository.includes("findMutationReceipt"), "Paper persistence contract must expose applied-mutation replay receipts.");
assert(paperTradingRepository.includes('"already_applied"') && paperTradingRepository.includes('"conflict"'), "Paper persistence contract must distinguish idempotent replay from stale-write conflict.");
assert(paperTradingAggregate.includes("validatePaperTradingTransition"), "Paper aggregate transitions must be centrally validated.");
assert(
  paperTradingAggregate.includes('next.request.status === "cancelled"') &&
    paperTradingAggregate.includes('next.request.status === "expired"'),
  "Paper aggregate transitions must persist cancellation/expiry only through the centralized lifecycle."
);
assert(paperTradingInMemoryRepository.includes("expectedRevision"), "Paper repository implementation must enforce optimistic concurrency.");
assert(paperTradingService.includes("executePreparePaperTrading") && paperTradingService.includes("resolveAppliedReplay"), "Paper application service must resolve exact replays before re-planning newer aggregate state.");
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "createClient(",
  "supabase.",
  "submitOrder("
]) {
  assert(
    !paperTradingService.includes(forbidden),
    `Paper application service must not invent time or activate database/provider behavior: ${forbidden}`
  );
}
assert(paperTradingCommands.includes("planCreatePaperTradingMutation"), "Paper application layer must plan create mutations through a shared command boundary.");
assert(paperTradingCommands.includes("planOpenPaperTradingMutation"), "Paper application layer must plan open mutations through the domain lifecycle.");
assert(paperTradingCommands.includes("planClosePaperTradingMutation"), "Paper application layer must plan close mutations through the domain lifecycle.");
assert(paperTradingCommands.includes("applyPaperTradingMutation"), "Paper application layer must execute only through the repository CAS boundary.");
assert(marketData.includes("validateMarketQuoteObservation"), "Market data domain must validate provider-neutral quotes.");
assert(marketData.includes("requireFreshMarketQuote"), "Market data domain must expose fail-closed freshness enforcement.");
assert(marketData.includes("validateFreshMarketQuotePermit"), "Market data domain must revalidate freshness permits against the exact required policy.");
assert(marketData.includes("market_data_stale") && marketData.includes("market_data_from_future"), "Market data freshness must distinguish stale and future-dated observations.");
assert(marketDataProvider.includes("readFreshMarketQuote"), "Market data provider boundary must normalize one quote read through freshness policy.");
assert(marketDataProvider.includes("different instrument than requested"), "Market data provider boundary must reject instrument identity drift.");
assert(
  paperFillDecision.includes("evaluatePaperEntryFill") &&
    paperFillDecision.includes("validateFreshMarketQuotePermit"),
  "Paper fill decisions must consume fresh market permits through the policy-bound validator."
);
assert(
  paperFillDecision.includes('"stop_order_requires_trigger_state"') &&
    paperFillDecision.includes('"ioc_requires_order_lifecycle"'),
  "Paper fill policy must fail closed for stop and IOC lifecycle semantics that are not modeled yet."
);
assert(
  paperFillDecision.includes('"buy_ask_unavailable"') &&
    paperFillDecision.includes('"sell_bid_unavailable"') &&
    paperFillDecision.includes('"limit_not_reached"'),
  "Paper fill policy must retain explicit no-fill/wait reasons instead of fabricating entry prices."
);
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "setTimeout(",
  "setInterval("
]) {
  assert(
    !paperFillDecision.includes(forbidden),
    `Paper fill decision must not activate hidden runtime behavior: ${forbidden}`
  );
}
assert(
  paperFillDecision.includes("executionFrictionPolicy") &&
    paperFillDecision.includes("createPaperExecutionFrictionEvidence"),
  "Paper entry fill policy must support optional structured execution friction evidence."
);
assert(
  paperExitFillDecision.includes("executionFrictionPolicy") &&
    paperExitFillDecision.includes("createPaperExecutionFrictionEvidence"),
  "Paper exit fill policy must support optional structured execution friction evidence."
);
assert(
  paperFollow.includes("PaperExecutionFrictionEvidence") &&
    paperFollow.includes("validatePaperExecutionFrictionEvidence"),
  "Paper fill persistence boundary must revalidate structured execution friction evidence."
);
assert(
  paperAccounting.includes("calculateOpenPaperPositionAccounting") &&
    paperAccounting.includes("calculateClosedPaperPositionAccounting") &&
    paperAccounting.includes("paperFillSimulatedCharges"),
  "Paper accounting must centralize gross/charge/net calculations."
);
assert(
  paperAccounting.includes("totalSimulatedCharges") &&
    !paperAccounting.includes("totalExecutionFriction"),
  "Paper net P&L must deduct simulated charges only; slippage is already embedded in fill prices."
);
for (const forbidden of [
  "fetch(",
  "compareAndSet(",
  "readQuote(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "Date.now",
  "Math.random"
]) {
  assert(
    !paperAccounting.includes(forbidden),
    `Paper accounting must remain pure: ${forbidden}`
  );
}
assert(
  paperPortfolioReadModel.includes("grossRealizedPnl") &&
    paperPortfolioReadModel.includes("netRealizedPnl") &&
    paperPortfolioReadModel.includes("simulatedChargesToDate"),
  "Paper portfolio must expose explicit gross, charge and net P&L semantics."
);
assert(
  paperExecutionFriction.includes("createPaperExecutionFrictionPolicy") &&
    paperExecutionFriction.includes("calculatePaperExecutionFriction"),
  "Paper execution friction must expose validated policy plus deterministic calculation."
);
for (const forbidden of [
  "fetch(",
  "compareAndSet(",
  "findByRequestId(",
  "readQuote(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "Date.now",
  "Math.random"
]) {
  assert(
    !paperExecutionFriction.includes(forbidden),
    `Paper execution friction must remain pure: ${forbidden}`
  );
}
assert(
  paperCloseProposal.includes("buildPaperCloseProposal") &&
    paperCloseProposal.includes("planClosePaperTradingMutation"),
  "Paper close proposal must use the existing validated close command planner."
);
for (const forbidden of [
  "compareAndSet(",
  "findByRequestId(",
  "readQuote(",
  "fetch(",
  "createClient(",
  "supabase.",
  "submitOrder("
]) {
  assert(
    !paperCloseProposal.includes(forbidden),
    `Paper close proposal must remain side-effect free: ${forbidden}`
  );
}
assert(
  paperExitMarketEvaluation.includes("evaluatePaperExitFromMarketProvider") &&
    paperExitMarketEvaluation.includes("readFreshMarketQuote") &&
    paperExitMarketEvaluation.includes("evaluatePaperExitFill"),
  "Paper exit market evaluation must compose exactly through one fresh quote read and the exit fill decision."
);
assert(
  paperExitMarketEvaluation.includes('"market_data_unavailable"') &&
    paperExitMarketEvaluation.includes('"market_data_stale"') &&
    paperExitMarketEvaluation.includes('"market_data_future"'),
  "Paper exit market evaluation must keep unavailable/stale/future states distinct."
);
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "compareAndSet(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "setTimeout(",
  "setInterval("
]) {
  assert(
    !paperExitMarketEvaluation.includes(forbidden),
    `Paper exit market evaluator must remain single-read and non-persistent: ${forbidden}`
  );
}
assert(
  paperExitFillDecision.includes("evaluatePaperExitFill") &&
    paperExitFillDecision.includes("validateFreshMarketQuotePermit"),
  "Paper exit decisions must consume the shared fresh market permit boundary."
);
assert(
  paperExitFillDecision.includes('"stop_loss_not_reached"') &&
    paperExitFillDecision.includes('"target_not_reached"') &&
    paperExitFillDecision.includes('"long_bid_unavailable"') &&
    paperExitFillDecision.includes('"short_ask_unavailable"'),
  "Paper exit fill policy must retain explicit trigger/liquidity wait states."
);
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "readQuote(",
  "compareAndSet(",
  "createClient(",
  "supabase.",
  "submitOrder("
]) {
  assert(
    !paperExitFillDecision.includes(forbidden),
    `Paper exit fill policy must remain pure and non-persistent: ${forbidden}`
  );
}
assert(
  paperPortfolioReadModel.includes("readPaperPortfolioFromMarketProvider") &&
    paperPortfolioReadModel.includes("readFreshMarketQuote") &&
    paperPortfolioReadModel.includes("markPaperTradingAggregate"),
  "Paper portfolio read model must compose owner-scoped repository reads with the shared market freshness and mark boundaries."
);
for (const forbidden of [
  "compareAndSet(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "setTimeout(",
  "setInterval("
]) {
  assert(
    !paperPortfolioReadModel.includes(forbidden),
    `Paper portfolio read model must remain read-only and non-polling: ${forbidden}`
  );
}
assert(
  paperOpenProposal.includes("buildPaperOpenProposal") &&
    paperOpenProposal.includes("planOpenPaperTradingMutation"),
  "Paper open proposal must use the existing validated open command planner."
);
for (const forbidden of [
  "compareAndSet(",
  "findByRequestId(",
  "readQuote(",
  "fetch(",
  "createClient(",
  "supabase.",
  "submitOrder("
]) {
  assert(
    !paperOpenProposal.includes(forbidden),
    `Paper open proposal must remain side-effect free: ${forbidden}`
  );
}
assert(
  paperEntryMarketEvaluation.includes("readFreshMarketQuote") &&
    paperEntryMarketEvaluation.includes("evaluatePaperEntryFill"),
  "Paper entry evaluation must compose exactly through the provider freshness boundary and paper fill decision."
);
assert(
  paperEntryMarketEvaluation.includes('"market_data_unavailable"') &&
    paperEntryMarketEvaluation.includes('"market_data_stale"') &&
    paperEntryMarketEvaluation.includes('"market_data_future"'),
  "Paper entry evaluation must keep unavailable/stale/future market-data states distinct."
);
for (const forbidden of [
  "Date.now",
  "Math.random",
  "fetch(",
  "createClient(",
  "supabase.",
  "submitOrder(",
  "setTimeout(",
  "setInterval("
]) {
  assert(
    !paperEntryMarketEvaluation.includes(forbidden),
    `Paper entry market evaluator must not activate hidden execution/polling behavior: ${forbidden}`
  );
}
assert(
  !/Date\.now|Math\.random|fetch\s*\(|createClient\s*\(|supabase\.|submitOrder\s*\(/.test(
    paperTradingCommands
  ),
  "Paper command planner must not invent time/randomness or activate provider/database behavior."
);
assert(
  /(explicit user confirmation|explicit confirmation|trader['’]s explicit confirmation)/i.test(executionArchitecture),
  "Execution architecture must retain explicit trader/user confirmation."
);
assert(/never automatically places an opposite trade/i.test(executionArchitecture), "Execution architecture must prohibit automatic compensating trades.");
assert(/Status:\s*\*\*RESOLVED/i.test(productDefinition), "Authoritative product definition must remain resolved.");

const bannedPublicClaims = [
  /SEBI verified/i,
  /guaranteed return/i,
  /risk[- ]?free/i,
  /sure[- ]?shot/i
];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else if (/\.(tsx|ts)$/.test(entry)) files.push(path);
  }
  return files;
}

for (const file of walk("src/app")) {
  const content = read(file);
  for (const pattern of bannedPublicClaims) {
    assert(!pattern.test(content), `Public app source contains prohibited unsupported claim ${pattern} in ${file}.`);
  }
}

console.log("Domain invariant checks passed: evidence/execution safety, provider controls, paper-trading lifecycle, fresh-quote fill decision boundaries, centralized P&L/risk rules, versioning and public-claim controls are intact.");
