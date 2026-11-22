import { notFound, redirect } from "next/navigation";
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
      {params.error === "signout" && <p role="alert">We couldn’t sign you out. Please try again.</p>}
      <form action={signOutCustomer}><button type="submit">Sign out</button></form>
    </main>
  );
}
