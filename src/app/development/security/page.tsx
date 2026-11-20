import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountSecurityManager } from "@/components/account/account-security-manager";
import { getSupabasePublicConfig } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import styles from "./security.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Development account security",
  robots: { index: false, follow: false },
};

export default async function DevelopmentSecurityPage() {
  if (!isDevelopmentAuthEnabled()) notFound();

  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || !isApprovedDevelopmentUser(data.user)) {
    redirect("/development");
  }

  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development">Back to development account</Link>
      <h1>Account security</h1>
      <AccountSecurityManager
        key={data.user.id}
        config={getSupabasePublicConfig()}
        primaryMethods={[{ kind: "password", label: "Development email and password" }]}
        signedOutPath="/development"
      />
    </main>
  );
}
