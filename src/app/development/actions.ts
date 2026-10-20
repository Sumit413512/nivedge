"use server";

import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";

export async function developmentSignIn(form: FormData) {
  if (!isDevelopmentAuthEnabled()) notFound();
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || !password || password.length > 1024) redirect("/development?error=signin");
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) redirect("/development?error=signin");
  if (!isApprovedDevelopmentUser(data.user)) {
    await client.auth.signOut({ scope: "local" });
    redirect("/development?error=signin");
  }
  redirect("/development");
}

export async function developmentSignOut() {
  if (!isDevelopmentAuthEnabled()) notFound();
  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) redirect("/development?error=signout");
  redirect("/development");
}
