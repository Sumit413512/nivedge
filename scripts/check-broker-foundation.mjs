import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

const policy = read("src/modules/brokers/provider-policy.ts");
const adapter = read("src/modules/brokers/adapter.ts");
const orderEncoder = read("src/modules/brokers/order-encoder.ts");
const submissionNormalizer = read("src/modules/brokers/submission-normalizer.ts");
const submissionTransportPlan = read("src/modules/brokers/submission-transport-plan.ts");
const reconciliationTransportPlan = read("src/modules/brokers/reconciliation-transport-plan.ts");
const reconciliationNormalizer = read("src/modules/brokers/reconciliation-normalizer.ts");
const reconciliationTriggerNormalizer = read("src/modules/brokers/reconciliation-trigger-normalizer.ts");
const providerCorrelation = read("src/domain/provider-correlation.ts");
const brokerIndex = read("src/modules/brokers/index.ts");
const submission = read("src/domain/execution-submission.ts");

for (const provider of ["upstox", "zerodha_kite", "dhanhq_partner"]) {
  assert(policy.includes(provider), `Broker policy missing ${provider}.`);
  const block = policy.match(new RegExp(`${provider}: \\{[\\s\\S]*?\\n  \\}`, "m"))?.[0] ?? "";
  assert(block.length > 0, `Could not inspect provider policy block for ${provider}.`);
  assert(/brokerHostsCredentialEntry:\s*true/.test(block), `Nivedge must not collect broker login credentials for ${provider}.`);
  assert(/serverSecretRequired:\s*true/.test(block), `Provider application secret for ${provider} must remain server-side.`);
  assert(/staticIpRequiredForOrderMutation:\s*true/.test(block), `${provider} must retain the current static-IP order-mutation constraint.`);
  assert(/sourceReviewedAt:\s*"2026-09-30"/.test(block), `${provider} provider policy review date must reflect the latest verified broker documentation.`);
}
assert(/upstox:[\s\S]*?authorizationModel:\s*"oauth2_authorization_code"[\s\S]*?sandboxOrderLifecycle:\s*true/.test(policy), "Upstox policy must retain OAuth and sandbox order-lifecycle evidence.");
assert(/zerodha_kite:[\s\S]*?authorizationModel:\s*"broker_hosted_request_token_exchange"[\s\S]*?verifiedWebhookChecksum:\s*true/.test(policy), "Zerodha policy must retain request-token and postback-checksum constraints.");
assert(/dhanhq_partner:[\s\S]*?authorizationModel:\s*"partner_consent_redirect"[\s\S]*?correlationOrderLookup:\s*true/.test(policy), "Dhan partner policy must retain consent flow and correlation lookup.");
assert(policy.includes("getProviderExecutionRequirements"), "Provider policy must expose domain execution requirements without enabling HTTP execution.");
assert(policy.includes("getProviderOrderCompatibilityPolicy"), "Provider policy must expose reviewed provider-order mappings.");
assert(policy.includes('liveEnabledPricedOrderTypes = ["limit", "stop_limit"]'), "Market and stop-market orders must remain disabled until provider market-protection semantics are modeled.");
assert(/dhanhq_partner:[\s\S]*?marketCodes:[\s\S]*?NSE:\s*"NSE_EQ"[\s\S]*?NFO:\s*"NSE_FNO"[\s\S]*?BFO:\s*"BSE_FNO"[\s\S]*?MCX:\s*"MCX_COMM"/.test(policy), "Dhan provider mapping must retain reviewed explicit segments without guessing CDS.");

assert(adapter.includes("BrokerEvidenceAdapter") && adapter.includes("BrokerExecutionAdapter"), "Broker read evidence and execution interfaces must remain separate.");
assert(adapter.includes("BrokerSubmissionReceipt = ExecutionSubmissionOutcome"), "Broker submission receipts must use the domain-owned normalized submission outcome.");
assert(submission.includes("readonly brokerConnectionId: string;"), "Submission command/reconciliation contracts must retain exact broker connection identity.");
assert(/submitOrder\(\s*command:\s*BrokerSubmissionCommand\s*\)/m.test(adapter), "Execution adapter submission must derive connection identity from the bound command, not an ambient argument.");
assert(/reconcileSubmission\(\s*request:\s*BrokerReconciliationRequest\s*\)/m.test(adapter), "Execution adapter reconciliation must derive connection identity from the bound request, not an ambient argument.");
assert(!/submitOrder\(\s*connectionId:/m.test(adapter), "Ambient connectionId must not be reintroduced into submitOrder.");
assert(!/reconcileSubmission\(\s*connectionId:/m.test(adapter), "Ambient connectionId must not be reintroduced into reconcileSubmission.");
assert(submission.includes('"broker_acknowledged"') && submission.includes("providerOrderId: string;") && submission.includes("acknowledgedAt: string;"), "Acknowledged submission outcomes must carry authoritative provider order identity and acknowledgement time.");
assert(submission.includes('"rejected"') && submission.includes("rejectionReason: string;") && submission.includes("rejectedAt: string;"), "Authoritative broker rejection must remain a first-class terminal submission outcome.");
assert(submission.includes('"unknown_reconciling"') && submission.includes("providerOrderId?: string;") && submission.includes("observedAt: string;"), "Ambiguous submission outcomes must remain representable without a provider order ID.");
assert(/Unknown outcomes[\s\S]*non-retry-safe until reconciliation/i.test(submission), "Ambiguous submission must prohibit blind retry.");
assert(adapter.includes("BrokerReconciliationRequest") && adapter.includes("reconcileSubmission"), "Reconciliation must be addressable from local submission evidence even when providerOrderId is absent.");
assert(submission.includes("createExecutionSubmissionReconciliationContext"), "Submission domain must construct reconciliation context from durable local evidence.");
assert(submission.includes("applyExecutionSubmissionReconciliationOutcome"), "Submission domain must own reconciliation state transitions.");
assert(adapter.includes("ExecutionSubmissionReconciliationOutcome"), "Broker reconciliation results must include the domain-normalized reconciliation outcome contract.");
assert(submission.includes("normalizedStatus") && submission.includes("conflictReason"), "Reconciliation must distinguish matched normalized execution state from unresolved conflict evidence.");
assert(!adapter.includes("reconcileOrder("), "Provider-order-ID-only reconciliation must not be reintroduced.");
for (const resolution of ['"matched"', '"still_unknown"', '"conflict"']) {
  assert(
    submission.includes(`resolution: ${resolution}`),
    `Domain reconciliation result missing ${resolution} state.`
  );
}
assert(!/fetch\s*\(|axios|https:\/\//.test(adapter), "Gate-4 broker adapter contract must not perform provider HTTP calls yet.");
assert(orderEncoder.includes("encodeProviderOrderRequest"), "Provider order encoder must remain explicit and pure.");
for (const path of ['"/v3/order/place"', '"/orders/regular"', '"/v2/orders"']) assert(orderEncoder.includes(path), `Provider order encoder missing reviewed route ${path}.`);
assert(!/fetch\s*\(|axios|https:\/\//.test(orderEncoder), "Provider order encoder must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token", "api_secret", "partner_secret", "Authorization"]) assert(!orderEncoder.includes(forbidden), `Provider order encoder must not expose credential field ${forbidden}.`);
assert(submissionNormalizer.includes("normalizeProviderSubmissionObservation"), "Provider submission normalizer must remain explicit.");
for (const provider of ["upstox", "zerodha_kite", "dhanhq_partner"]) assert(submissionNormalizer.includes(`case "${provider}"`), `Provider submission normalizer missing ${provider} behavior.`);
for (const status of ['"broker_acknowledged"', '"rejected"', '"unknown_reconciling"']) assert(submissionNormalizer.includes(status), `Provider submission normalizer missing domain outcome ${status}.`);
assert(submissionNormalizer.includes("data.order_ids.length !== 1"), "Upstox multi-order placement responses must remain ambiguous instead of collapsing to one order.");
assert(submissionNormalizer.includes('status === "REJECTED" || status === "EXPIRED"'), "Dhan terminal placement rejection/expiry must remain explicit.");
assert(!/fetch\s*\(|axios|https:\/\//.test(submissionNormalizer), "Provider submission normalizer must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token", "api_secret", "partner_secret", "Authorization"]) assert(!submissionNormalizer.includes(forbidden), `Provider submission normalizer must not expose credential field ${forbidden}.`);
assert(brokerIndex.includes('export * from "./order-encoder";'), "Broker module surface must export the pure order encoder.");
assert(brokerIndex.includes('export * from "./submission-normalizer";'), "Broker module surface must export the pure submission normalizer.");
assert(brokerIndex.includes('export * from "./submission-transport-plan";'), "Broker module surface must export the pure submission transport plan.");
assert(brokerIndex.includes('export * from "./reconciliation-transport-plan";'), "Broker module surface must export the pure reconciliation transport plan.");
assert(brokerIndex.includes('export * from "./reconciliation-normalizer";'), "Broker module surface must export the pure reconciliation normalizer.");
assert(brokerIndex.includes('export * from "./reconciliation-trigger-normalizer";'), "Broker module surface must export the callback reconciliation trigger normalizer.");
assert(orderEncoder.includes("createProviderCorrelationReference"), "Provider order encoder must stamp the Nivedge correlation identity.");
assert(orderEncoder.includes("tag: correlationReference"), "Upstox/Zerodha provider payloads must retain the Nivedge correlation tag.");
assert(orderEncoder.includes("correlationId: correlationReference"), "Dhan provider payload must retain the Nivedge correlation identity.");
assert(providerCorrelation.includes('createHash("sha256")'), "Provider correlation identity must remain deterministic SHA-256 derived.");
assert(providerCorrelation.includes('/^NV[A-F0-9]{18}$/'), "Provider correlation identity must remain in the 20-character canonical format.");
assert(submissionTransportPlan.includes("createProviderSubmissionTransportPlan"), "Provider submission transport planning must remain explicit and pure.");
for (const origin of ["https://api-hft.upstox.com", "https://api.kite.trade", "https://api.dhan.co"]) assert(submissionTransportPlan.includes(origin), `Provider submission transport plan missing reviewed origin ${origin}.`);
for (const authKind of ["upstox_bearer_session", "zerodha_kite_session", "dhan_session"]) assert(submissionTransportPlan.includes(`"${authKind}"`), `Provider submission transport plan missing auth descriptor ${authKind}.`);
assert(submissionTransportPlan.includes('automaticRetryAllowed: false'), "Provider submission transport plans must prohibit automatic retry.");
assert(submissionTransportPlan.includes('retryDisposition: "reconcile_before_resubmit"'), "Provider submission transport plans must require reconciliation before any resubmission.");
assert(submissionTransportPlan.includes("credentialBundleReference"), "Provider submission transport plan must use an opaque server-side credential reference.");
assert(!/fetch\s*\(|axios|XMLHttpRequest/.test(submissionTransportPlan), "Provider submission transport planner must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token:", "api_secret", "partner_secret", "Authorization:"]) assert(!submissionTransportPlan.includes(forbidden), `Provider submission transport planner must not embed credential field/value ${forbidden}.`);
assert(reconciliationTransportPlan.includes("createProviderReconciliationTransportPlan"), "Provider reconciliation transport planning must remain explicit and pure.");
for (const path of ["/v2/order/history", "/v2/order/details", "/orders", "/v2/orders/external/"]) assert(reconciliationTransportPlan.includes(path), `Provider reconciliation plan missing reviewed lookup route ${path}.`);
assert(reconciliationTransportPlan.includes('"daily_orderbook_exact_tag_scan"'), "Zerodha lost-order-id reconciliation must retain exact-tag daily-orderbook filtering.");
assert(reconciliationTransportPlan.includes('automaticResubmissionAllowed: false'), "Reconciliation plans must never authorize blind resubmission.");
assert(reconciliationTransportPlan.includes('retryDisposition: "reconcile_before_resubmit"'), "Reconciliation plans must preserve reconcile-before-resubmit policy.");
assert(!/fetch\s*\(|axios|XMLHttpRequest/.test(reconciliationTransportPlan), "Provider reconciliation planner must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token:", "api_secret", "partner_secret", "Authorization:"]) assert(!reconciliationTransportPlan.includes(forbidden), `Provider reconciliation planner must not embed credential field/value ${forbidden}.`);
assert(reconciliationNormalizer.includes("normalizeProviderReconciliationObservation"), "Provider reconciliation normalizer must remain explicit.");
for (const provider of ["upstox", "zerodha_kite", "dhanhq_partner"]) assert(reconciliationNormalizer.includes(`case "${provider}"`), `Provider reconciliation normalizer missing ${provider} behavior.`);
for (const resolution of ['"matched"', '"still_unknown"', '"conflict"']) assert(reconciliationNormalizer.includes(resolution), `Provider reconciliation normalizer missing domain resolution ${resolution}.`);
for (const status of ['"broker_acknowledged"', '"partially_filled"', '"filled"', '"rejected"', '"cancelled"']) assert(reconciliationNormalizer.includes(status), `Provider reconciliation normalizer missing normalized status ${status}.`);
assert(reconciliationNormalizer.includes("candidateProviderOrderIds"), "Provider reconciliation normalizer must retain provider-order conflict evidence.");
assert(reconciliationNormalizer.includes("filledQuantity") && reconciliationNormalizer.includes("expectedQuantity"), "Provider reconciliation normalizer must bind fill evidence to the original order quantity.");
assert(!/fetch\s*\(|axios|XMLHttpRequest/.test(reconciliationNormalizer), "Provider reconciliation normalizer must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token", "api_secret", "partner_secret", "Authorization"]) assert(!reconciliationNormalizer.includes(forbidden), `Provider reconciliation normalizer must not expose credential field ${forbidden}.`);
assert(reconciliationTriggerNormalizer.includes("normalizeProviderCallbackToReconciliationTrigger"), "Provider callback reconciliation-trigger normalizer must remain explicit.");
for (const provider of ["upstox", "zerodha_kite", "dhanhq_partner"]) assert(reconciliationTriggerNormalizer.includes(`case "${provider}"`), `Provider callback reconciliation-trigger normalizer missing ${provider} behavior.`);
for (const invariant of ["requiresLocalSubmissionBinding: true", "requiresAuthoritativeReconciliation: true", "authoritativeExecutionEvidence: false", "automaticResubmissionAllowed: false"]) assert(reconciliationTriggerNormalizer.includes(invariant), `Provider callback reconciliation trigger missing safety invariant ${invariant}.`);
assert(reconciliationTriggerNormalizer.includes("checksum_claim_present_verification_required"), "Zerodha callback checksum presence must remain verification-required rather than trusted.");
assert(reconciliationTriggerNormalizer.includes('createHash("sha256")'), "Provider callback payload deduplication key must remain deterministic SHA-256 derived.");
assert(!reconciliationTriggerNormalizer.includes("normalizedStatus"), "Provider callbacks must not directly construct normalized execution state.");
assert(!/fetch\\s*\\(|axios|XMLHttpRequest/.test(reconciliationTriggerNormalizer), "Provider callback reconciliation-trigger normalizer must not perform HTTP calls.");
for (const forbidden of ["client_secret", "access_token", "api_secret", "partner_secret", "Authorization"]) assert(!reconciliationTriggerNormalizer.includes(forbidden), `Provider callback reconciliation-trigger normalizer must not expose credential field ${forbidden}.`);
for (const forbidden of ["client_secret", "access_token", "password", "api_secret", "partner_secret"]) assert(!adapter.includes(forbidden), `Broker UI/domain adapter contract must not expose secret field ${forbidden}.`);

console.log("Broker foundation checks passed: provider constraints, deterministic provider correlation, exact connection-bound execution, submission/reconciliation transport planning, submission/reconciliation response normalization, evidence/execution separation and reconcile-before-resubmit safety are intact.");
