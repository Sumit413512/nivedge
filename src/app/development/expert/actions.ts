"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { getReviewerAccess } from "@/modules/experts/development-expert";

const applicantPath = "/development/expert";
const reviewPath = applicantPath + "/review";

async function requireOwnOrigin() {
  const request = await headers();
  if (!isDevelopmentMutationOrigin(request.get("origin"), request.get("host"), process.env.NODE_ENV)) notFound();
}

function textField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validLength(value: string, min: number, max: number) {
  const length = Array.from(value).length;
  return length >= min && length <= max;
}

export async function submitDevelopmentExpertApplication(form: FormData) {
  await requireOwnOrigin();
  const { client, userId } = await getApprovedDevelopmentAccount();
  const displayName = textField(form, "displayName");
  const registrationType = textField(form, "registrationType");
  const registrationNumber = textField(form, "registrationNumber").toUpperCase();
  const disclosure = textField(form, "disclosure");
  if (!validLength(displayName, 2, 120) || !validLength(disclosure, 10, 2000) ||
    !["research_analyst", "investment_adviser"].includes(registrationType) ||
    !/^[A-Z0-9/-]{5,40}$/.test(registrationNumber)) {
    redirect(applicantPath + "?state=invalid");
  }
  const { error } = await client.from("development_expert_applications").insert({
    applicant_id: userId,
    display_name: displayName,
    registration_type: registrationType,
    registration_number: registrationNumber,
    disclosure,
  });
  redirect(applicantPath + (error && error.code !== "23505" ? "?state=unavailable" : ""));
}

export async function recordDevelopmentExpertDecision(form: FormData) {
  await requireOwnOrigin();
  const account = await getApprovedDevelopmentAccount();
  const access = await getReviewerAccess(account);
  if (access === "denied") notFound();
  if (access !== "ready") redirect(reviewPath);
  const applicationId = textField(form, "applicationId");
  const decision = textField(form, "decision");
  const reason = textField(form, "reason");
  const offset = textField(form, "offset");
  const destination = /^\d{1,5}$/.test(offset) ? reviewPath + "?offset=" + offset : reviewPath;
  const querySeparator = destination.includes("?") ? "&" : "?";
  const registrationChecked = decision === "approved" && form.get("registrationChecked") === "checked";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(applicationId) ||
    !["approved", "rejected", "suspended"].includes(decision) || !validLength(reason, 10, 1000) ||
    (decision === "approved" && !registrationChecked)) {
    redirect(destination + querySeparator + "state=invalid");
  }
  const { error } = await account.client.from("development_expert_decisions").insert({
    application_id: applicationId,
    reviewer_id: account.userId,
    decision,
    reason,
    registration_checked: registrationChecked,
  });
  redirect(destination + (error ? querySeparator + "state=unavailable" : ""));
}
