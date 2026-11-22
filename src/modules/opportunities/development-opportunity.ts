import "server-only";
import type { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";

type Account = Awaited<ReturnType<typeof getApprovedDevelopmentAccount>>;

export const draftFields = "id,revision,author_id,title,symbol,thesis,risks,state,review_reason,withdrawal_reason,paper_market,paper_direction";
export const publicationFields = "id,author_name,title,symbol,thesis,risks,published_at,paper_market,paper_direction";
export const opportunityId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findDevelopmentExpert(account: Account) {
  const { data, error } = await account.client.from("development_expert_applications")
    .select("id,development_expert_decisions(decision)")
    .eq("applicant_id", account.userId).maybeSingle();
  if (error) return { status: "unavailable" } as const;
  const decisions = data?.development_expert_decisions ?? [];
  if (!data || !decisions.some((row) => row.decision === "approved") || decisions.some((row) => row.decision === "suspended")) {
    return { status: "ineligible" } as const;
  }
  return { status: "approved", id: data.id } as const;
}
