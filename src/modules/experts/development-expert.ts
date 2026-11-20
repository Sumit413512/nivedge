import "server-only";
import { evaluateStepUp } from "@/modules/identity/step-up-policy";
import type { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";

type Account = Awaited<ReturnType<typeof getApprovedDevelopmentAccount>>;

export const applicationSelection = "id,applicant_id,display_name,registration_type,registration_number,disclosure,submitted_at,development_expert_decisions(decision,reason,decided_at)";

export function getApplicationStatus(decisions: readonly { decision: string }[]) {
  if (decisions.some((entry) => entry.decision === "suspended")) return "Suspended";
  if (decisions.some((entry) => entry.decision === "approved")) return "Approved";
  if (decisions.some((entry) => entry.decision === "rejected")) return "Rejected";
  return "Awaiting review";
}

export async function getReviewerAccess({ client, user }: Account) {
  if (user.app_metadata.nivedge_expert_reviewer !== true) return "denied";
  const { data, error } = await client.auth.getClaims();
  const claims = data?.claims;
  if (error || claims?.sub !== user.id || claims.aal !== "aal2") return "verify";
  const amr = claims.amr as unknown;
  const last: unknown = Array.isArray(amr) ? amr[0] : null;
  const method = last && typeof last === "object" && "method" in last && "timestamp" in last &&
    typeof last.method === "string" && typeof last.timestamp === "number" && Number.isFinite(last.timestamp)
    ? [{ method: last.method, timestamp: last.timestamp }]
    : [];
  const decision = evaluateStepUp({
    userId: user.id,
    assuranceLevel: "aal2",
    authenticationMethods: method,
    appMetadata: user.app_metadata,
  }, "compliance.approve_expert");
  return decision.satisfied ? "ready" : "expired";
}
