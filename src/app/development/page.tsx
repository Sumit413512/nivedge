import { notFound } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { developmentSignIn, developmentSignOut } from "./actions";
import { DevelopmentProfile } from "./profile";
import styles from "./development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development access", robots: { index: false, follow: false } };

export default async function DevelopmentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isDevelopmentAuthEnabled()) notFound();
  const client = await createSupabaseServerClient();
  const { data } = await client.auth.getUser();
  const { error } = await searchParams;
  return (
    <main id="main-content" className={styles.page}>
      <p className={styles.eyebrow}>Development environment</p>
      <h1>NIVEDGE development access</h1>
      <p>For approved development accounts. Read-only broker connectivity is separately gated; live order submission remains unavailable.</p>
      {error && <p role="alert">{error === "signout" ? "Unable to sign out. Please try again." : "Unable to sign in. Check your details and try again."}</p>}
      {data.user && isApprovedDevelopmentUser(data.user) ? (
        <>
          <p>Signed in as {data.user.email ?? "your development account"}.</p>
          <p><Link href="/development/onboarding" prefetch={false}>View your setup checklist</Link></p>
          <DevelopmentProfile key={data.user.id} />
          <p><Link href="/development/security" prefetch={false}>Manage account security</Link></p>
          <p><Link href="/development/brokers" prefetch={false}>Open read-only broker connections</Link></p>
          <p><Link href="/development/options" prefetch={false}>Open Zerodha-backed Development Options</Link></p>
          <p><Link href="/development/consent" prefetch={false}>Open consent rehearsal</Link></p>
          <p><Link href="/development/expert" prefetch={false}>Open expert application</Link></p>
          <p><Link href="/development/opportunities" prefetch={false}>Open development opportunities</Link></p>
          <p><Link href="/development/experts" prefetch={false}>Discover and compare publication authors</Link></p>
          <p><Link href="/development/paper">Open saved paper plans and journal</Link></p>
          <form action={developmentSignOut}><button type="submit">Confirm sign out of this device</button></form>
        </>
      ) : (
        <form action={developmentSignIn}>
          <p><label htmlFor="development-email">Email</label><br /><input id="development-email" name="email" type="email" autoComplete="username" maxLength={254} required /></p>
          <p><label htmlFor="development-password">Password</label><br /><input id="development-password" name="password" type="password" autoComplete="current-password" maxLength={1024} required /></p>
          <button type="submit">Sign in</button>
        </form>
      )}
    </main>
  );
}
