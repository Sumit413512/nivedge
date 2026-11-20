import "server-only";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isApprovedDevelopmentUser } from "./development-auth";
import { isDevelopmentAuthEnabled } from "./development-auth-server";

export async function getApprovedDevelopmentAccount() {
  if (!isDevelopmentAuthEnabled()) notFound();
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isApprovedDevelopmentUser(data.user)) redirect("/development");
  return { client, user: data.user, userId: data.user.id };
}
