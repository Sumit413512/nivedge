"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { getReviewerAccess } from "@/modules/experts/development-expert";
import { findDevelopmentExpert, opportunityId } from "@/modules/opportunities/development-opportunity";

const drafts = "/development/opportunities/manage";
const review = "/development/opportunities/review";

async function requireOwnOrigin() {
  const h = await headers();
  if (!isDevelopmentMutationOrigin(h.get("origin"), h.get("host"), process.env.NODE_ENV)) notFound();
}

function text(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function fits(value: string, min: number, max: number) {
  const length = Array.from(value).length;
  return length >= min && length <= max;
}

function revisionFrom(form: FormData) {
  const revision = Number(text(form, "revision"));
  return Number.isSafeInteger(revision) && revision > 0 && revision <= 2147483647 ? revision : null;
}

export async function saveDevelopmentOpportunity(form: FormData) {
  await requireOwnOrigin();
  const account = await getApprovedDevelopmentAccount();
  const expert = await findDevelopmentExpert(account);
  if (expert.status !== "approved") redirect(drafts + "?message=unavailable");

  const title = text(form, "title");
  const symbol = text(form, "symbol").toUpperCase();
  const thesis = text(form, "thesis");
  const risks = text(form, "risks");
  const market = text(form, "paperMarket");
  const direction = text(form, "paperDirection");
  const paperFieldsValid = (!market && !direction) || (["NSE", "BSE"].includes(market) && ["long", "short"].includes(direction));
  const id = text(form, "id");
  const intent = text(form, "intent");
  const revision = revisionFrom(form);
  if (!fits(title,5,120) || !/^[A-Z0-9][A-Z0-9._-]{0,23}$/.test(symbol) ||
    !fits(thesis,15,3000) || !fits(risks,15,2000) || !paperFieldsValid ||
    (id && (!opportunityId.test(id) || !revision)) || !["save","submit"].includes(intent) || (intent === "submit" && !id)) {
    redirect(drafts + "?message=invalid");
  }
  const content = { title, symbol, thesis, risks, paper_market: market || null, paper_direction: direction || null };
  const table = account.client.from("development_opportunity_drafts");
  const result = id
    ? await table.update({ ...content, state: intent === "submit" ? "submitted" : "draft" })
      .eq("id",id).eq("author_id",account.userId).eq("state","draft").eq("revision",revision!).select("id").maybeSingle()
    : await table.insert({ ...content, author_id: account.userId, expert_application_id: expert.id }).select("id").single();
  redirect(drafts + (result.data && !result.error ? "?message=saved" : "?message=conflict"));
}

export async function reviewDevelopmentOpportunity(form: FormData) {
  await requireOwnOrigin();
  const account = await getApprovedDevelopmentAccount();
  const access = await getReviewerAccess(account);
  if (access === "denied") notFound();
  if (access !== "ready") redirect(review);

  const id = text(form,"id");
  const revision = revisionFrom(form);
  const decision = text(form,"decision");
  const reason = text(form,"reason");
  if (!opportunityId.test(id) || !revision || !fits(reason,10,1000) ||
    !["published","rejected","withdrawn"].includes(decision)) redirect(review + "?message=invalid");

  const withdrawn = decision === "withdrawn";
  const { data, error } = await account.client.from("development_opportunity_drafts")
    .update(withdrawn ? { state: decision, withdrawal_reason: reason } : { state: decision, review_reason: reason })
    .eq("id",id).eq("revision",revision).neq("author_id",account.userId)
    .eq("state",withdrawn ? "published" : "submitted").select("id").maybeSingle();
  redirect(review + (data && !error ? "?message=saved" : "?message=conflict"));
}
