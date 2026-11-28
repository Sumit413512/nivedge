import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer } from "@/modules/identity/customer-auth";
import { getCustomerAuthConfig } from "@/modules/identity/customer-auth-server";
import { signOutCustomer } from "../actions";
import styles from "../account.module.css";

export const metadata = { title: "Your account" };

export default async function AccountPage({
  searchParams,
}: { searchParams: Promise<{ error?: string }> }) {
  if (!await getCustomerAuthConfig()) notFound();

  const client = await createSupabaseServerClient({ httpOnly: true });
  const { data, error } = await client.auth.getUser();
  if (error || !isVerifiedCustomer(data.user)) redirect("/sign-in");

  const params = await searchParams;
  return (
    <main id="main-content" className={styles.page}>
      <h1>Your account</h1>
      <p>Verified email <strong>{data.user?.email}</strong></p>
      <p>Your account is verified. Market-data availability and broker permissions are managed separately.</p>
      <nav className={styles.accountTools} aria-label="Account workspace">
        <Link href="/markets"><strong>Open Markets</strong><span>Find an instrument and start your research.</span></Link>
        <Link href="/paper-trades"><strong>Paper Trades</strong><span>Review the plans and history available to you.</span></Link>
        <Link href="/brokers"><strong>Broker availability</strong><span>Check supported connections and requirements.</span></Link>
        <Link href="/learn"><strong>Trading guides</strong><span>Understand the tools and their limitations.</span></Link>
      </nav>
      {params.error === "signout" && <p role="alert">We couldn’t sign you out. Please try again.</p>}
      <form action={signOutCustomer}><button type="submit">Sign out</button></form>
    </main>
  );
}

