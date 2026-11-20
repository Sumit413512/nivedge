"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { loadDevelopmentConsent } from "@/modules/identity/development-consent";

const path = "/development/consent";

export async function acceptDevelopmentConsent(form: FormData) {
  const context = await getApprovedDevelopmentAccount();
  if (form.getAll("accepted").length !== 1 || form.get("accepted") !== "accepted") redirect(path + "?status=unchecked");
  const document = await loadDevelopmentConsent(context);
  if (document.status !== "ready" || form.getAll("documentId").length !== 1 || form.get("documentId") !== document.id) {
    redirect(path + "?status=changed");
  }

  if (!document.acceptedAt) {
    const { error } = await context.client.from("user_consents").insert({
      user_id: context.userId,
      terms_version_id: document.id,
      accepted_via: "web",
    });
    // Two submissions can race. Only treat a duplicate as success if our row exists.
    if (error) {
      if (error.code !== "23505") redirect(path + "?status=failed");
      const recorded = await loadDevelopmentConsent(context);
      if (recorded.status !== "ready" || recorded.id !== document.id || !recorded.acceptedAt) redirect(path + "?status=changed");
    }
  }

  revalidatePath(path);
  redirect(path);
}
