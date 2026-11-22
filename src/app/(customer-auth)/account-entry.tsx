import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isVerifiedCustomer, type EmailCodeIntent } from "@/modules/identity/customer-auth";
import { getCustomerAuthConfig } from "@/modules/identity/customer-auth-server";
import styles from "./account.module.css";
import { EmailCodeForm } from "./email-code-form";

export async function AccountEntry({ intent }: { intent: EmailCodeIntent }) {
  const config = await getCustomerAuthConfig();
  const registering = intent === "register";
  if (config) {
    const client = await createSupabaseServerClient({ httpOnly: true });
    const { data, error } = await client.auth.getUser();
    if (!error && isVerifiedCustomer(data.user)) redirect("/account");
  }

  return (
    <main id="main-content" className={styles.page}>
      <h1>{registering ? "Create your NIVEDGE account" : "Sign in to NIVEDGE"}</h1>
      {config ? (
        <>
          <p>{registering ? "Verify your email to create an account." : "Enter the email you registered with."} We’ll send you a one-time code.</p>
          <EmailCodeForm intent={intent} siteKey={config.turnstileSiteKey} />
          <p>We use your email to verify your account and Cloudflare Turnstile to protect this form.</p>
          <p>{registering ? "Already registered? " : "New to NIVEDGE? "}
            <Link href={registering ? "/sign-in" : "/register"}>{registering ? "Sign in" : "Register"}</Link>
          </p>
        </>
      ) : (
        <>
          <p>Public {registering ? "registration" : "sign-in"} will open after email verification is ready.</p>
          <p><Link href="/learn">Browse the trading guides</Link></p>
        </>
      )}
    </main>
  );
}
