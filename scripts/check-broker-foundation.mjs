import { readFileSync } from "node:fs";

function read(path) { return readFileSync(path, "utf8"); }
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

const policy = read("src/modules/brokers/provider-policy.ts");
const adapter = read("src/modules/brokers/adapter.ts");

for (const provider of ["upstox", "zerodha_kite", "dhanhq_partner"]) {
  assert(policy.includes(provider), `Broker policy missing ${provider}.`);
  const block = policy.match(new RegExp(`${provider}: \\{[\\s\\S]*?\\n  \\}`, "m"))?.[0] ?? "";
  assert(block.length > 0, `Could not inspect provider policy block for ${provider}.`);
  assert(/brokerHostsCredentialEntry:\s*true/.test(block), `Nivedge must not collect broker login credentials for ${provider}.`);
  assert(/serverSecretRequired:\s*true/.test(block), `Provider application secret for ${provider} must remain server-side.`);
  assert(/staticIpRequiredForOrderMutation:\s*true/.test(block), `${provider} must retain the current static-IP order-mutation constraint.`);
}
assert(/upstox:[\s\S]*?authorizationModel:\s*"oauth2_authorization_code"[\s\S]*?sandboxOrderLifecycle:\s*true/.test(policy), "Upstox policy must retain OAuth and sandbox order-lifecycle evidence.");
assert(/zerodha_kite:[\s\S]*?authorizationModel:\s*"broker_hosted_request_token_exchange"[\s\S]*?verifiedWebhookChecksum:\s*true/.test(policy), "Zerodha policy must retain request-token and postback-checksum constraints.");
assert(/dhanhq_partner:[\s\S]*?authorizationModel:\s*"partner_consent_redirect"[\s\S]*?correlationOrderLookup:\s*true/.test(policy), "Dhan partner policy must retain consent flow and correlation lookup.");

assert(adapter.includes("BrokerEvidenceAdapter") && adapter.includes("BrokerExecutionAdapter"), "Broker read evidence and execution interfaces must remain separate.");
assert(adapter.includes('"broker_acknowledged" | "unknown_reconciling"'), "Submission receipt must not imply fill before reconciliation.");
assert(adapter.includes("must be reconciled before any retry"), "Ambiguous submission must prohibit blind retry.");
assert(!/fetch\s*\(|axios|https:\/\//.test(adapter), "Gate-4 broker adapter contract must not perform provider HTTP calls yet.");
for (const forbidden of ["client_secret", "access_token", "password", "api_secret", "partner_secret"]) assert(!adapter.includes(forbidden), `Broker UI/domain adapter contract must not expose secret field ${forbidden}.`);

console.log("Broker foundation checks passed: provider constraints, server-only credential boundary, evidence/execution separation and reconciliation safety are intact.");
