import "server-only";
import { createHash } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isApprovedDevelopmentUser } from "./development-auth";
import { isDevelopmentAuthEnabled } from "./development-auth-server";

const documents = {
  "development-rehearsal-v1": "This document is for a NIVEDGE development consent rehearsal. Use only approved test accounts and test data.",
  "development-rehearsal-v2": "This document is for a NIVEDGE development consent rehearsal. Use only approved test accounts and test data. You are reviewing a revised rehearsal document.",
} as const;

export async function getDevelopmentConsentContext() {
  if (!isDevelopmentAuthEnabled()) notFound();

  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isApprovedDevelopmentUser(data.user)) redirect("/development");
  return { client, userId: data.user.id };
}

type ConsentContext = Awaited<ReturnType<typeof getDevelopmentConsentContext>>;

export async function loadDevelopmentConsent({ client, userId }: ConsentContext) {
  const { data: row, error } = await client.from("terms_versions")
    .select("id,version,content_sha256,effective_at")
    .eq("document_type", "terms_of_use")
    .eq("status", "active")
    .in("version", Object.keys(documents))
    .order("effective_at", { ascending: false })
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return { status: "unavailable" } as const;
  if (!row) return { status: "unpublished" } as const;
  const body = documents[row.version as keyof typeof documents];
  if (!row.effective_at || !body || createHash("sha256").update(body).digest("hex") !== row.content_sha256) {
    return { status: "unavailable" } as const;
  }

  const { data: receipt, error: receiptError } = await client.from("user_consents")
    .select("accepted_at")
    .eq("user_id", userId)
    .eq("terms_version_id", row.id)
    .maybeSingle();

  if (receiptError) return { status: "unavailable" } as const;
  return {
    status: "ready",
    id: row.id,
    version: row.version,
    effectiveAt: row.effective_at,
    body,
    acceptedAt: receipt?.accepted_at ?? null,
  } as const;
}
